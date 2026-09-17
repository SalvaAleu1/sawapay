import "server-only";
import { Decimal } from "@prisma/client/runtime/library";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { generateTransactionReference } from "@/lib/accountNumber";
import { positiveMoney } from "@/lib/core/money";
import { LedgerError } from "@/lib/financial/errors";
import { assessTransactionRisk } from "@/lib/risk/engine";
import { getCardProvider } from "@/lib/gateway/card/registry";
import type { CardWebhookEvent } from "@/lib/gateway/card/types";
import {
  consumeReservedWallet,
  getCardClearingAccount
} from "@/lib/gateway/card/accounting";
import {
  ensureWallet,
  reserveAvailable,
  releaseReserved
} from "@/lib/financial/walletEngine";
import {
  getUserWalletLiabilityAccount,
  postJournal
} from "@/lib/financial/generalLedger";
import { writeAuditLog } from "@/lib/audit";
import { enqueueApplicationEvent } from "@/lib/webhooks/delivery";
import { createNotification } from "@/lib/notifications";

type Tx = Prisma.TransactionClient;

async function refundedCardPrincipal(tx: Tx, originalTransactionId: string) {
  const rows = await tx.$queryRaw<Array<{ total: string }>>`
    SELECT COALESCE(SUM(t."amount"), 0)::text AS "total"
    FROM "Transaction" t
    INNER JOIN "ProviderMovement" pm ON pm."transactionId" = t."id"
    WHERE t."type"::text = 'REFUND'
      AND t."providerKind"::text = 'CARD'
      AND t."status"::text IN ('PENDING', 'PROCESSING', 'COMPLETED')
      AND pm."rawResponse"->>'originalTransactionId' = ${originalTransactionId}
  `;
  return new Decimal(rows[0]?.total ?? 0);
}

export async function getCardRefundedAmount(originalTransactionId: string) {
  return prisma.$transaction((tx) => refundedCardPrincipal(tx, originalTransactionId));
}

function assertRefundRisk(action: "ALLOW" | "REVIEW" | "BLOCK") {
  if (action !== "ALLOW") {
    throw new LedgerError(
      "REFUND_REVIEW_REQUIRED",
      "This card refund requires compliance review before it can be processed."
    );
  }
}

export async function refundCardPayment(input: {
  businessOwnerUserId: string;
  originalTransactionId: string;
  amount: Decimal | string | number;
  reason?: string;
  idempotencyKey?: string;
}) {
  const original = await prisma.transaction.findUnique({
    where: { id: input.originalTransactionId },
    include: { providerMovement: true }
  });
  if (
    !original ||
    original.type !== "MERCHANT_PAYMENT" ||
    original.providerKind !== "CARD" ||
    original.status !== "COMPLETED" ||
    !original.merchantAccountId ||
    !original.providerMovement?.providerReference
  ) {
    throw new LedgerError("PAYMENT_NOT_REFUNDABLE", "The original card payment is not refundable.");
  }
  const business = await prisma.businessAccount.findUnique({
    where: { id: original.merchantAccountId }
  });
  if (!business || business.userId !== input.businessOwnerUserId) {
    throw new LedgerError("REFUND_FORBIDDEN", "You can refund only payments received by your business.");
  }

  const amount = positiveMoney(input.amount, original.currencyCode);
  const provider = getCardProvider(original.providerMovement.providerKey);
  if (!provider || provider.getStatus().state === "NOT_CONFIGURED") {
    throw new LedgerError("CARD_PROVIDER_UNAVAILABLE", "The original card provider is not currently available.");
  }
  const risk = await assessTransactionRisk({
    userId: input.businessOwnerUserId,
    operation: "REFUND",
    amount,
    currencyCode: original.currencyCode
  });
  assertRefundRisk(risk.action);

  const prepared = await prisma.$transaction(
    async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Transaction" WHERE "id" = ${input.originalTransactionId} FOR UPDATE`;
      if (input.idempotencyKey) {
        const existing = await tx.transaction.findUnique({
          where: { idempotencyKey: input.idempotencyKey },
          include: { providerMovement: true }
        });
        if (existing) {
          if (existing.type !== "REFUND" || existing.providerKind !== "CARD") {
            throw new LedgerError("IDEMPOTENCY_CONFLICT", "Refund idempotency key is already used.");
          }
          const total = await refundedCardPrincipal(tx, input.originalTransactionId);
          return {
            existing: true as const,
            transactionId: existing.id,
            reference: existing.reference,
            status: existing.status,
            amount: existing.amount.toString(),
            currencyCode: existing.currencyCode,
            originalTransactionId: input.originalTransactionId,
            remainingRefundable: original.amount.sub(total).toString(),
            providerReference: existing.providerMovement?.providerReference ?? null
          };
        }
      }

      const lockedOriginal = await tx.transaction.findUnique({
        where: { id: input.originalTransactionId },
        include: { providerMovement: true }
      });
      if (
        !lockedOriginal ||
        lockedOriginal.status !== "COMPLETED" ||
        lockedOriginal.providerKind !== "CARD" ||
        !lockedOriginal.providerMovement?.providerReference
      ) {
        throw new LedgerError("PAYMENT_NOT_REFUNDABLE", "The original card payment is not refundable.");
      }

      const total = await refundedCardPrincipal(tx, input.originalTransactionId);
      const remaining = lockedOriginal.amount.sub(total);
      if (amount.gt(remaining)) {
        throw new LedgerError(
          "REFUND_EXCEEDS_REMAINING",
          "Refund amount exceeds the remaining refundable principal."
        );
      }

      const merchantWallet = await ensureWallet(tx, input.businessOwnerUserId);
      await reserveAvailable(tx, {
        walletId: merchantWallet.id,
        currencyCode: lockedOriginal.currencyCode,
        amount
      });

      const reference = generateTransactionReference();
      const refundTransaction = await tx.transaction.create({
        data: {
          reference,
          idempotencyKey: input.idempotencyKey,
          type: "REFUND",
          status: "PENDING",
          currencyCode: lockedOriginal.currencyCode,
          amount,
          feeAmount: 0,
          usdEquivalentAmount: risk.amountUsd,
          description: input.reason || "Card payment refund",
          senderUserId: input.businessOwnerUserId,
          merchantAccountId: lockedOriginal.merchantAccountId,
          providerKind: "CARD"
        }
      });
      await tx.riskDecision.update({
        where: { id: risk.decisionId },
        data: { transactionId: refundTransaction.id }
      });
      await tx.providerMovement.create({
        data: {
          transactionId: refundTransaction.id,
          providerKey: lockedOriginal.providerMovement.providerKey,
          flow: "PAYOUT",
          requestReference: reference,
          status: "PENDING",
          providerStatus: "REFUND_REQUESTED",
          rawResponse: {
            kind: "CARD_REFUND",
            originalTransactionId: lockedOriginal.id,
            originalProviderReference: lockedOriginal.providerMovement.providerReference,
            reservedAmount: amount.toString(),
            reason: input.reason?.slice(0, 280) || null
          }
        }
      });
      await writeAuditLog(
        {
          actorType: "user",
          actorId: input.businessOwnerUserId,
          action: "card_refund.requested",
          targetType: "Transaction",
          targetId: refundTransaction.id,
          metadata: {
            originalTransactionId: lockedOriginal.id,
            providerKey: lockedOriginal.providerMovement.providerKey,
            amount: amount.toString(),
            currency: lockedOriginal.currencyCode
          }
        },
        tx
      );

      return {
        existing: false as const,
        transactionId: refundTransaction.id,
        reference,
        status: refundTransaction.status,
        amount: amount.toString(),
        currencyCode: refundTransaction.currencyCode,
        originalTransactionId: lockedOriginal.id,
        remainingRefundable: remaining.sub(amount).toString(),
        originalProviderReference: lockedOriginal.providerMovement.providerReference,
        providerKey: lockedOriginal.providerMovement.providerKey
      };
    },
    { isolationLevel: "Serializable" }
  );

  if (prepared.existing) return prepared;

  try {
    const response = await provider.createRefund({
      originalProviderReference: prepared.originalProviderReference,
      amount: prepared.amount,
      currencyCode: prepared.currencyCode,
      merchantReference: prepared.reference
    });
    const providerReference = response.providerReference.trim();
    if (!providerReference) {
      throw new Error("Card provider returned no refund reference.");
    }
    await prisma.$transaction([
      prisma.transaction.update({
        where: { id: prepared.transactionId },
        data: {
          status: response.status === "SUCCEEDED" ? "PROCESSING" : "PENDING",
          providerReference
        }
      }),
      prisma.providerMovement.update({
        where: { transactionId: prepared.transactionId },
        data: {
          providerReference,
          status: response.status === "SUCCEEDED" ? "PROCESSING" : "PENDING",
          providerStatus: response.status === "SUCCEEDED" ? "REFUND_ACCEPTED_SYNC" : "REFUND_PENDING"
        }
      })
    ]);

    if (response.status === "SUCCEEDED") {
      return completeCardRefundFromWebhook(prepared.providerKey, {
        eventId: `sync-refund:${providerReference}`,
        eventType: "REFUND_SUCCEEDED",
        providerReference,
        relatedProviderReference: prepared.originalProviderReference,
        amount: prepared.amount,
        currencyCode: prepared.currencyCode
      });
    }
    return { ...prepared, status: "PENDING", providerReference };
  } catch (error) {
    await prisma.$transaction(async (tx) => {
      await tx.transaction.updateMany({
        where: { id: prepared.transactionId, status: { in: ["PENDING", "PROCESSING"] } },
        data: {
          status: "PROCESSING",
          failureReason: "Refund request outcome is awaiting provider reconciliation."
        }
      });
      await tx.providerMovement.updateMany({
        where: { transactionId: prepared.transactionId },
        data: {
          status: "PROCESSING",
          providerStatus: "REFUND_REQUEST_OUTCOME_UNKNOWN"
        }
      });
      await writeAuditLog(
        {
          actorType: "system",
          action: "card_refund.provider_outcome_unknown",
          targetType: "Transaction",
          targetId: prepared.transactionId,
          metadata: { providerKey: prepared.providerKey }
        },
        tx
      );
    });
    console.error("card refund provider request requires reconciliation", error);
    return { ...prepared, status: "PROCESSING", providerReference: null };
  }
}

export async function completeCardRefundFromWebhook(
  providerKey: string,
  event: CardWebhookEvent
) {
  const movement = await prisma.providerMovement.findFirst({
    where: { providerKey, providerReference: event.providerReference, flow: "PAYOUT" },
    select: { transactionId: true }
  });
  if (!movement) {
    throw new LedgerError("CARD_REFUND_NOT_FOUND", "Card refund reference was not found.");
  }

  const result = await prisma.$transaction(
    async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "Transaction" WHERE "id" = ${movement.transactionId} FOR UPDATE`;
      const refund = await tx.transaction.findUnique({
        where: { id: movement.transactionId },
        include: { providerMovement: true }
      });
      if (!refund || refund.type !== "REFUND" || refund.providerKind !== "CARD" || !refund.senderUserId) {
        throw new LedgerError("CARD_REFUND_NOT_FOUND", "Card refund transaction is invalid.");
      }
      if (refund.status === "COMPLETED") {
        return { outcome: "already_completed" as const, refund, applicationId: null as string | null };
      }
      const metadata = (refund.providerMovement?.rawResponse ?? {}) as Record<string, unknown>;
      const originalTransactionId = typeof metadata.originalTransactionId === "string"
        ? metadata.originalTransactionId
        : null;
      if (!originalTransactionId) {
        throw new LedgerError("CARD_REFUND_METADATA_MISSING", "Card refund metadata is incomplete.");
      }
      if (event.amount && !positiveMoney(event.amount, refund.currencyCode).eq(refund.amount)) {
        throw new LedgerError("CARD_REFUND_AMOUNT_MISMATCH", "Card provider refund amount does not match SawaPay.");
      }
      if (event.currencyCode && event.currencyCode.toUpperCase() !== refund.currencyCode) {
        throw new LedgerError("CARD_REFUND_CURRENCY_MISMATCH", "Card provider refund currency does not match SawaPay.");
      }

      const merchantWallet = await ensureWallet(tx, refund.senderUserId);
      await consumeReservedWallet(tx, {
        walletId: merchantWallet.id,
        currencyCode: refund.currencyCode,
        amount: refund.amount,
        transactionId: refund.id
      });
      const merchantLiability = await getUserWalletLiabilityAccount(
        tx,
        refund.senderUserId,
        refund.currencyCode
      );
      const clearing = await getCardClearingAccount(tx, providerKey, refund.currencyCode);
      await postJournal(tx, {
        transactionId: refund.id,
        description: "SawaPay card refund",
        metadata: {
          originalTransactionId,
          providerKey,
          providerReference: event.providerReference,
          eventId: event.eventId
        },
        lines: [
          { ledgerAccountId: merchantLiability.id, direction: "DEBIT", amount: refund.amount },
          { ledgerAccountId: clearing.id, direction: "CREDIT", amount: refund.amount }
        ]
      });
      const completed = await tx.transaction.update({
        where: { id: refund.id },
        data: {
          status: "COMPLETED",
          completedAt: new Date(),
          providerReference: event.providerReference,
          failureReason: null
        }
      });
      await tx.providerMovement.update({
        where: { transactionId: refund.id },
        data: {
          status: "COMPLETED",
          providerStatus: event.eventType,
          callbackReceivedAt: new Date(),
          rawResponse: {
            ...metadata,
            completedEventId: event.eventId,
            refundProviderReference: event.providerReference
          } as Prisma.InputJsonValue
        }
      });
      await writeAuditLog(
        {
          actorType: "system",
          action: "card_refund.completed",
          targetType: "Transaction",
          targetId: refund.id,
          metadata: {
            originalTransactionId,
            providerKey,
            providerReference: event.providerReference,
            amount: refund.amount.toString(),
            currency: refund.currencyCode
          }
        },
        tx
      );
      const checkout = await tx.checkoutSession.findUnique({
        where: { transactionId: originalTransactionId },
        select: { applicationId: true, id: true }
      });
      return {
        outcome: "completed" as const,
        refund: completed,
        originalTransactionId,
        checkoutId: checkout?.id ?? null,
        applicationId: checkout?.applicationId ?? null
      };
    },
    { isolationLevel: "Serializable" }
  );

  if (result.outcome === "completed") {
    if (result.applicationId) {
      await enqueueApplicationEvent({
        applicationId: result.applicationId,
        transactionId: result.refund.id,
        eventType: "payment.refunded",
        payload: {
          checkoutSessionId: result.checkoutId,
          refundTransactionId: result.refund.id,
          originalTransactionId: result.originalTransactionId,
          reference: result.refund.reference,
          amount: result.refund.amount.toString(),
          currency: result.refund.currencyCode,
          status: result.refund.status,
          paymentMethod: "card",
          provider: providerKey
        }
      }).catch((error) => console.error("card refund webhook enqueue failed", error));
    }
    await createNotification({
      userId: result.refund.senderUserId!,
      category: "transaction",
      title: "Card refund completed",
      body:
        `Refund ${result.refund.reference} completed for ${result.refund.amount.toString()} ` +
        `${result.refund.currencyCode}.`,
      email: true
    }).catch((error) => console.error("card refund notification enqueue failed", error));
  }

  const remaining = result.outcome === "completed" && result.originalTransactionId
    ? (await prisma.transaction.findUnique({ where: { id: result.originalTransactionId } }))?.amount
        .sub(await getCardRefundedAmount(result.originalTransactionId)).toString() ?? "0"
    : "0";
  return {
    transactionId: result.refund.id,
    reference: result.refund.reference,
    status: result.refund.status,
    amount: result.refund.amount.toString(),
    currencyCode: result.refund.currencyCode,
    originalTransactionId: result.outcome === "completed" ? result.originalTransactionId : "",
    remainingRefundable: remaining
  };
}

export async function failCardRefundFromWebhook(providerKey: string, event: CardWebhookEvent) {
  const movement = await prisma.providerMovement.findFirst({
    where: { providerKey, providerReference: event.providerReference, flow: "PAYOUT" },
    include: { transaction: true }
  });
  if (!movement) throw new LedgerError("CARD_REFUND_NOT_FOUND", "Card refund reference was not found.");
  if (movement.transaction.status === "COMPLETED") {
    return { outcome: "ignored_completed" as const, transactionId: movement.transactionId };
  }

  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "Transaction" WHERE "id" = ${movement.transactionId} FOR UPDATE`;
    const refund = await tx.transaction.findUnique({
      where: { id: movement.transactionId },
      include: { providerMovement: true }
    });
    if (!refund || !refund.senderUserId || refund.status === "COMPLETED") return;
    const merchantWallet = await ensureWallet(tx, refund.senderUserId);
    await releaseReserved(tx, {
      walletId: merchantWallet.id,
      currencyCode: refund.currencyCode,
      amount: refund.amount
    });
    await tx.transaction.update({
      where: { id: refund.id },
      data: {
        status: "FAILED",
        failureReason: event.failureReason?.slice(0, 500) || "Card refund was declined by the provider."
      }
    });
    await tx.providerMovement.update({
      where: { transactionId: refund.id },
      data: {
        status: "FAILED",
        providerStatus: event.eventType,
        callbackReceivedAt: new Date()
      }
    });
    await writeAuditLog(
      {
        actorType: "system",
        action: "card_refund.failed",
        targetType: "Transaction",
        targetId: refund.id,
        metadata: { providerKey, providerReference: event.providerReference, eventId: event.eventId }
      },
      tx
    );
  });
  return { outcome: "failed" as const, transactionId: movement.transactionId };
}
