import "server-only";
import { Decimal } from "@prisma/client/runtime/library";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { positiveMoney } from "@/lib/core/money";
import { generateTransactionReference } from "@/lib/accountNumber";
import { LedgerError } from "@/lib/financial/errors";
import type { CardWebhookEvent } from "@/lib/gateway/card/types";
import {
  consumeReservedWallet,
  getCardClearingAccount,
  getChargebackReceivableAccount,
  reserveUpToAvailable
} from "@/lib/gateway/card/accounting";
import { ensureWallet, releaseReserved } from "@/lib/financial/walletEngine";
import { getUserWalletLiabilityAccount, postJournal } from "@/lib/financial/generalLedger";
import { writeAuditLog } from "@/lib/audit";
import { enqueueApplicationEvent } from "@/lib/webhooks/delivery";
import { createNotification } from "@/lib/notifications";

type DisputeMetadata = {
  kind: "CARD_DISPUTE";
  providerKey: string;
  originalTransactionId: string;
  originalProviderReference: string;
  amount: string;
  currencyCode: string;
  reservedAmount: string;
  unfundedAmount: string;
  automationBlocked?: boolean;
  eventId: string;
  cardBrand?: string | null;
  cardLast4?: string | null;
  outcome?: "WON" | "LOST";
  chargebackTransactionId?: string;
  chargebackShortfall?: string;
};

function parseDisputeMetadata(value: Prisma.JsonValue | null): DisputeMetadata {
  const data = (value ?? {}) as Record<string, unknown>;
  if (
    data.kind !== "CARD_DISPUTE" ||
    typeof data.providerKey !== "string" ||
    typeof data.originalTransactionId !== "string" ||
    typeof data.originalProviderReference !== "string" ||
    typeof data.amount !== "string" ||
    typeof data.currencyCode !== "string" ||
    typeof data.reservedAmount !== "string" ||
    typeof data.unfundedAmount !== "string" ||
    typeof data.eventId !== "string"
  ) {
    throw new LedgerError("CARD_DISPUTE_METADATA_INVALID", "Card dispute metadata is incomplete.");
  }
  return data as unknown as DisputeMetadata;
}

async function applicationForTransaction(transactionId: string) {
  return prisma.checkoutSession.findUnique({
    where: { transactionId },
    select: { id: true, applicationId: true }
  });
}

export async function openCardDispute(providerKey: string, event: CardWebhookEvent) {
  if (!event.relatedProviderReference) {
    throw new LedgerError(
      "CARD_DISPUTE_REFERENCE_MISSING",
      "Card dispute webhook does not identify the original payment."
    );
  }
  const movement = await prisma.providerMovement.findFirst({
    where: {
      providerKey,
      providerReference: event.relatedProviderReference,
      flow: "COLLECTION"
    },
    include: { transaction: true }
  });
  if (
    !movement ||
    movement.transaction.providerKind !== "CARD" ||
    movement.transaction.status !== "COMPLETED" ||
    !movement.transaction.merchantAccountId
  ) {
    throw new LedgerError("CARD_PAYMENT_NOT_FOUND", "Disputed card payment was not found.");
  }
  const original = movement.transaction;
  // Keep the nullable database field narrowed before passing it to Prisma's unique selector.
  const merchantAccountId = original.merchantAccountId;
  if (!merchantAccountId) {
    throw new LedgerError("CARD_PAYMENT_NOT_FOUND", "Disputed card payment has no merchant account.");
  }
  const business = await prisma.businessAccount.findUnique({
    where: { id: merchantAccountId }
  });
  if (!business) throw new LedgerError("MERCHANT_NOT_FOUND", "Merchant account was not found.");

  const currencyCode = event.currencyCode?.toUpperCase() || original.currencyCode;
  const amount = event.amount
    ? positiveMoney(event.amount, currencyCode)
    : new Decimal(original.amount);
  const automationBlocked =
    currencyCode !== original.currencyCode || amount.gt(original.amount);

  const created = await prisma.$transaction(
    async (tx) => {
      const existing = await tx.complianceCase.findFirst({
        where: {
          caseType: "FRAUD",
          providerReference: event.providerReference,
          businessAccountId: business.id
        }
      });
      if (existing) {
        return { caseRecord: existing, existing: true as const };
      }

      const merchantWallet = await ensureWallet(tx, business.userId);
      const reserved = automationBlocked
        ? new Decimal(0)
        : await reserveUpToAvailable(tx, {
            walletId: merchantWallet.id,
            currencyCode: original.currencyCode,
            amount
          });
      const unfunded = amount.sub(reserved);
      const metadata: DisputeMetadata = {
        kind: "CARD_DISPUTE",
        providerKey,
        originalTransactionId: original.id,
        originalProviderReference: event.relatedProviderReference!,
        amount: amount.toString(),
        currencyCode,
        reservedAmount: reserved.toString(),
        unfundedAmount: unfunded.toString(),
        automationBlocked,
        eventId: event.eventId,
        cardBrand: event.cardBrand?.slice(0, 32) || null,
        cardLast4: /^\d{4}$/.test(event.cardLast4 ?? "") ? event.cardLast4 : null
      };
      const caseRecord = await tx.complianceCase.create({
        data: {
          userId: business.userId,
          businessAccountId: business.id,
          caseType: "FRAUD",
          status: automationBlocked ? "ACTION_REQUIRED" : "UNDER_REVIEW",
          riskLevel: automationBlocked || unfunded.gt(0) ? "CRITICAL" : "HIGH",
          title: "Card payment dispute opened",
          reason: event.failureReason?.slice(0, 500) || "The cardholder or issuer opened a payment dispute.",
          providerReference: event.providerReference,
          metadata: metadata as Prisma.InputJsonValue
        }
      });
      await writeAuditLog(
        {
          actorType: "system",
          action: "card_dispute.opened",
          targetType: "ComplianceCase",
          targetId: caseRecord.id,
          metadata: {
            originalTransactionId: original.id,
            providerKey,
            disputeReference: event.providerReference,
            amount: amount.toString(),
            currency: currencyCode,
            reservedAmount: reserved.toString(),
            unfundedAmount: unfunded.toString(),
            automationBlocked
          }
        },
        tx
      );
      return { caseRecord, existing: false as const };
    },
    { isolationLevel: "Serializable" }
  );

  if (!created.existing) {
    const checkout = await applicationForTransaction(original.id);
    if (checkout?.applicationId) {
      await enqueueApplicationEvent({
        applicationId: checkout.applicationId,
        transactionId: original.id,
        eventType: "payment.dispute_opened",
        payload: {
          checkoutSessionId: checkout.id,
          transactionId: original.id,
          disputeReference: event.providerReference,
          amount: amount.toString(),
          currency: currencyCode,
          provider: providerKey,
          status: created.caseRecord.status
        }
      }).catch((error) => console.error("card dispute webhook enqueue failed", error));
    }
    await createNotification({
      userId: business.userId,
      category: "transaction",
      title: "Card payment dispute opened",
      body:
        `A ${amount.toString()} ${currencyCode} card dispute was opened for payment ` +
        `${original.reference}. Review is required in SawaPay.`,
      email: true
    }).catch((error) => console.error("card dispute notification enqueue failed", error));
  }

  return {
    outcome: created.existing ? "already_open" : "opened",
    caseId: created.caseRecord.id,
    status: created.caseRecord.status
  };
}

export async function resolveCardDisputeWon(providerKey: string, event: CardWebhookEvent) {
  const record = await prisma.complianceCase.findFirst({
    where: {
      caseType: "FRAUD",
      providerReference: event.providerReference
    }
  });
  if (!record || !record.businessAccountId) {
    throw new LedgerError("CARD_DISPUTE_NOT_FOUND", "Card dispute case was not found.");
  }
  const metadata = parseDisputeMetadata(record.metadata);
  if (metadata.providerKey !== providerKey) {
    throw new LedgerError("CARD_PROVIDER_MISMATCH", "Card dispute provider does not match the case.");
  }
  if (metadata.outcome === "WON") return { outcome: "already_won" as const, caseId: record.id };
  if (metadata.outcome === "LOST") {
    throw new LedgerError("CARD_DISPUTE_ALREADY_RESOLVED", "Card dispute was already resolved as lost.");
  }

  const business = await prisma.businessAccount.findUnique({ where: { id: record.businessAccountId } });
  if (!business) throw new LedgerError("MERCHANT_NOT_FOUND", "Merchant account was not found.");
  const reservedAmount = new Decimal(metadata.reservedAmount);

  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "ComplianceCase" WHERE "id" = ${record.id} FOR UPDATE`;
    const current = await tx.complianceCase.findUnique({ where: { id: record.id } });
    if (!current) return;
    const currentMetadata = parseDisputeMetadata(current.metadata);
    if (currentMetadata.outcome) return;

    if (reservedAmount.gt(0)) {
      const wallet = await ensureWallet(tx, business.userId);
      await releaseReserved(tx, {
        walletId: wallet.id,
        currencyCode: metadata.currencyCode,
        amount: reservedAmount
      });
    }
    await tx.complianceCase.update({
      where: { id: record.id },
      data: {
        status: "RESOLVED",
        resolvedAt: new Date(),
        metadata: { ...currentMetadata, outcome: "WON", resolvedEventId: event.eventId } as Prisma.InputJsonValue
      }
    });
    await writeAuditLog(
      {
        actorType: "system",
        action: "card_dispute.won",
        targetType: "ComplianceCase",
        targetId: record.id,
        metadata: {
          originalTransactionId: metadata.originalTransactionId,
          providerKey,
          disputeReference: event.providerReference,
          releasedAmount: reservedAmount.toString()
        }
      },
      tx
    );
  });

  const checkout = await applicationForTransaction(metadata.originalTransactionId);
  if (checkout?.applicationId) {
    await enqueueApplicationEvent({
      applicationId: checkout.applicationId,
      transactionId: metadata.originalTransactionId,
      eventType: "payment.dispute_won",
      payload: {
        checkoutSessionId: checkout.id,
        transactionId: metadata.originalTransactionId,
        disputeReference: event.providerReference,
        amount: metadata.amount,
        currency: metadata.currencyCode,
        provider: providerKey
      }
    }).catch((error) => console.error("card dispute won webhook enqueue failed", error));
  }
  await createNotification({
    userId: business.userId,
    category: "transaction",
    title: "Card dispute resolved in your favor",
    body: `Dispute ${event.providerReference} was resolved in your favor and reserved funds were released.`,
    email: true
  }).catch((error) => console.error("card dispute won notification enqueue failed", error));

  return { outcome: "won" as const, caseId: record.id };
}

export async function resolveCardDisputeLost(providerKey: string, event: CardWebhookEvent) {
  const record = await prisma.complianceCase.findFirst({
    where: { caseType: "FRAUD", providerReference: event.providerReference }
  });
  if (!record || !record.businessAccountId) {
    throw new LedgerError("CARD_DISPUTE_NOT_FOUND", "Card dispute case was not found.");
  }
  const metadata = parseDisputeMetadata(record.metadata);
  if (metadata.providerKey !== providerKey) {
    throw new LedgerError("CARD_PROVIDER_MISMATCH", "Card dispute provider does not match the case.");
  }
  if (metadata.outcome === "LOST") {
    return { outcome: "already_lost" as const, caseId: record.id, transactionId: metadata.chargebackTransactionId };
  }
  if (metadata.outcome === "WON") {
    throw new LedgerError("CARD_DISPUTE_ALREADY_RESOLVED", "Card dispute was already resolved as won.");
  }
  if (metadata.automationBlocked) {
    await prisma.complianceCase.update({
      where: { id: record.id },
      data: { status: "ACTION_REQUIRED", riskLevel: "CRITICAL" }
    });
    return { outcome: "manual_review_required" as const, caseId: record.id };
  }

  const business = await prisma.businessAccount.findUnique({ where: { id: record.businessAccountId } });
  if (!business) throw new LedgerError("MERCHANT_NOT_FOUND", "Merchant account was not found.");
  const amount = positiveMoney(metadata.amount, metadata.currencyCode);
  const reserved = new Decimal(metadata.reservedAmount);
  const shortfall = amount.sub(reserved);

  const result = await prisma.$transaction(
    async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "ComplianceCase" WHERE "id" = ${record.id} FOR UPDATE`;
      const current = await tx.complianceCase.findUnique({ where: { id: record.id } });
      if (!current) throw new LedgerError("CARD_DISPUTE_NOT_FOUND", "Card dispute case was not found.");
      const currentMetadata = parseDisputeMetadata(current.metadata);
      if (currentMetadata.outcome === "LOST") {
        return {
          transactionId: currentMetadata.chargebackTransactionId ?? "",
          reference: "",
          alreadyResolved: true as const
        };
      }
      if (currentMetadata.outcome === "WON") {
        throw new LedgerError("CARD_DISPUTE_ALREADY_RESOLVED", "Card dispute was already resolved as won.");
      }

      const existing = await tx.transaction.findUnique({
        where: { idempotencyKey: `card-chargeback:${providerKey}:${event.providerReference}` }
      });
      if (existing) {
        return { transactionId: existing.id, reference: existing.reference, alreadyResolved: true as const };
      }

      const reference = generateTransactionReference();
      const chargeback = await tx.transaction.create({
        data: {
          reference,
          idempotencyKey: `card-chargeback:${providerKey}:${event.providerReference}`,
          type: "REVERSAL",
          status: "PROCESSING",
          currencyCode: metadata.currencyCode,
          amount,
          feeAmount: 0,
          description: `Card chargeback for ${metadata.originalTransactionId}`,
          senderUserId: business.userId,
          merchantAccountId: business.id,
          providerKind: "CARD",
          providerReference: event.providerReference
        }
      });

      const wallet = await ensureWallet(tx, business.userId);
      if (reserved.gt(0)) {
        await consumeReservedWallet(tx, {
          walletId: wallet.id,
          currencyCode: metadata.currencyCode,
          amount: reserved,
          transactionId: chargeback.id
        });
      }

      const clearing = await getCardClearingAccount(tx, providerKey, metadata.currencyCode);
      const lines: Array<{ ledgerAccountId: string; direction: "DEBIT" | "CREDIT"; amount: Decimal }> = [];
      if (reserved.gt(0)) {
        const merchantLiability = await getUserWalletLiabilityAccount(
          tx,
          business.userId,
          metadata.currencyCode
        );
        lines.push({ ledgerAccountId: merchantLiability.id, direction: "DEBIT", amount: reserved });
      }
      if (shortfall.gt(0)) {
        const receivable = await getChargebackReceivableAccount(
          tx,
          business.id,
          metadata.currencyCode
        );
        lines.push({ ledgerAccountId: receivable.id, direction: "DEBIT", amount: shortfall });
      }
      lines.push({ ledgerAccountId: clearing.id, direction: "CREDIT", amount });
      await postJournal(tx, {
        transactionId: chargeback.id,
        description: "SawaPay card chargeback",
        metadata: {
          originalTransactionId: metadata.originalTransactionId,
          disputeReference: event.providerReference,
          providerKey,
          complianceCaseId: record.id,
          reservedAmount: reserved.toString(),
          shortfall: shortfall.toString()
        },
        lines
      });

      const completed = await tx.transaction.update({
        where: { id: chargeback.id },
        data: { status: "COMPLETED", completedAt: new Date() }
      });
      await tx.complianceCase.update({
        where: { id: record.id },
        data: {
          status: shortfall.gt(0) ? "ACTION_REQUIRED" : "RESOLVED",
          riskLevel: shortfall.gt(0) ? "CRITICAL" : "HIGH",
          resolvedAt: shortfall.gt(0) ? null : new Date(),
          metadata: {
            ...currentMetadata,
            outcome: "LOST",
            resolvedEventId: event.eventId,
            chargebackTransactionId: completed.id,
            chargebackShortfall: shortfall.toString()
          } as Prisma.InputJsonValue
        }
      });
      await writeAuditLog(
        {
          actorType: "system",
          action: "card_dispute.lost",
          targetType: "Transaction",
          targetId: completed.id,
          metadata: {
            originalTransactionId: metadata.originalTransactionId,
            complianceCaseId: record.id,
            providerKey,
            disputeReference: event.providerReference,
            amount: amount.toString(),
            reservedAmount: reserved.toString(),
            shortfall: shortfall.toString()
          }
        },
        tx
      );
      return { transactionId: completed.id, reference: completed.reference, alreadyResolved: false as const };
    },
    { isolationLevel: "Serializable" }
  );

  if (!result.alreadyResolved) {
    const checkout = await applicationForTransaction(metadata.originalTransactionId);
    if (checkout?.applicationId) {
      await enqueueApplicationEvent({
        applicationId: checkout.applicationId,
        transactionId: result.transactionId,
        eventType: "payment.dispute_lost",
        payload: {
          checkoutSessionId: checkout.id,
          originalTransactionId: metadata.originalTransactionId,
          chargebackTransactionId: result.transactionId,
          disputeReference: event.providerReference,
          amount: metadata.amount,
          currency: metadata.currencyCode,
          provider: providerKey,
          shortfall: shortfall.toString()
        }
      }).catch((error) => console.error("card dispute lost webhook enqueue failed", error));
    }
    await createNotification({
      userId: business.userId,
      category: "transaction",
      title: "Card dispute lost",
      body:
        `Dispute ${event.providerReference} was resolved against your business. ` +
        (shortfall.gt(0)
          ? `Your SawaPay account has an outstanding chargeback balance of ${shortfall.toString()} ${metadata.currencyCode}.`
          : "Reserved funds were applied to the chargeback."),
      email: true
    }).catch((error) => console.error("card dispute lost notification enqueue failed", error));
  }

  return {
    outcome: result.alreadyResolved ? "already_lost" : "lost",
    caseId: record.id,
    transactionId: result.transactionId,
    shortfall: shortfall.toString()
  };
}
