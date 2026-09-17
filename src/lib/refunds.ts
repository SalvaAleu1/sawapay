import "server-only";
import { Decimal } from "@prisma/client/runtime/library";
import { prisma } from "@/lib/db";
import { positiveMoney } from "@/lib/core/money";
import { generateTransactionReference } from "@/lib/accountNumber";
import { LedgerError } from "@/lib/financial/errors";
import { assessTransactionRisk } from "@/lib/risk/engine";
import { ensureWallet, debitAvailable, creditAvailable } from "@/lib/financial/walletEngine";
import { getUserWalletLiabilityAccount, postJournal } from "@/lib/financial/generalLedger";
import { writeAuditLog } from "@/lib/audit";
import { createNotification } from "@/lib/notifications";
import { enqueueApplicationEvent } from "@/lib/webhooks/delivery";
import { refundCardPayment } from "@/lib/gateway/card/refunds";

export interface RefundMerchantPaymentInput {
  businessOwnerUserId: string;
  originalTransactionId: string;
  amount: Decimal | string | number;
  reason?: string;
  idempotencyKey?: string;
}

export async function refundMerchantPayment(input: RefundMerchantPaymentInput) {
  const paymentRail = await prisma.transaction.findUnique({
    where: { id: input.originalTransactionId },
    select: { providerKind: true }
  });
  if (paymentRail?.providerKind === "CARD") {
    return refundCardPayment(input);
  }

  const original = await prisma.merchantPayment.findUnique({
    where: { transactionId: input.originalTransactionId },
    include: { transaction: true, businessAccount: true }
  });
  if (!original || original.transaction.status !== "COMPLETED") {
    throw new LedgerError("PAYMENT_NOT_REFUNDABLE", "The original merchant payment is not refundable.");
  }
  if (original.businessAccount.userId !== input.businessOwnerUserId) {
    throw new LedgerError("REFUND_FORBIDDEN", "You can refund only payments received by your business.");
  }
  const amount = positiveMoney(input.amount, original.transaction.currencyCode);
  const risk = await assessTransactionRisk({
    userId: input.businessOwnerUserId,
    operation: "REFUND",
    amount,
    currencyCode: original.transaction.currencyCode
  });
  if (risk.action !== "ALLOW") {
    throw new LedgerError("REFUND_REVIEW_REQUIRED", "This refund requires compliance review before it can be processed.");
  }

  if (input.idempotencyKey) {
    const existing = await prisma.transaction.findUnique({
      where: { idempotencyKey: input.idempotencyKey },
      include: { refund: true }
    });
    if (existing?.refund) {
      const refunded = await prisma.refund.aggregate({
        where: { originalTransactionId: existing.refund.originalTransactionId },
        _sum: { amount: true }
      });
      return {
        transactionId: existing.id,
        reference: existing.reference,
        status: existing.status,
        amount: existing.amount.toString(),
        currencyCode: existing.currencyCode,
        originalTransactionId: existing.refund.originalTransactionId,
        remainingRefundable: original.transaction.amount.sub(refunded._sum.amount ?? 0).toString()
      };
    }
    if (existing) throw new LedgerError("IDEMPOTENCY_CONFLICT", "Refund idempotency key is already used.");
  }

  const result = await prisma.$transaction(async (tx) => {
    await tx.$queryRawUnsafe(
      'SELECT "id" FROM "Transaction" WHERE "id" = $1 FOR UPDATE',
      input.originalTransactionId
    );

    if (input.idempotencyKey) {
      const existing = await tx.transaction.findUnique({
        where: { idempotencyKey: input.idempotencyKey },
        include: { refund: true }
      });
      if (existing?.refund) {
        const refunded = await tx.refund.aggregate({
          where: { originalTransactionId: existing.refund.originalTransactionId },
          _sum: { amount: true }
        });
        return {
          merchantUserId: input.businessOwnerUserId,
          payerUserId: original.payerUserId,
          transactionId: existing.id,
          reference: existing.reference,
          status: existing.status,
          amount: existing.amount.toString(),
          currencyCode: existing.currencyCode,
          originalTransactionId: existing.refund.originalTransactionId,
          remainingRefundable: original.transaction.amount.sub(refunded._sum.amount ?? 0).toString()
        };
      }
      if (existing) throw new LedgerError("IDEMPOTENCY_CONFLICT", "Refund idempotency key is already used.");
    }

    const lockedPayment = await tx.merchantPayment.findUnique({
      where: { transactionId: input.originalTransactionId },
      include: { transaction: true, businessAccount: true }
    });
    if (!lockedPayment || lockedPayment.transaction.status !== "COMPLETED") {
      throw new LedgerError("PAYMENT_NOT_REFUNDABLE", "The original merchant payment is not refundable.");
    }
    if (lockedPayment.businessAccount.userId !== input.businessOwnerUserId) {
      throw new LedgerError("REFUND_FORBIDDEN", "You can refund only payments received by your business.");
    }

    const totals = await tx.refund.aggregate({
      where: { originalTransactionId: input.originalTransactionId },
      _sum: { amount: true }
    });
    const alreadyRefunded = new Decimal(totals._sum.amount ?? 0);
    const remaining = lockedPayment.transaction.amount.sub(alreadyRefunded);
    if (amount.gt(remaining)) {
      throw new LedgerError("REFUND_EXCEEDS_REMAINING", "Refund amount exceeds the remaining refundable principal.");
    }

    const merchantWallet = await ensureWallet(tx, input.businessOwnerUserId);
    const payerWallet = await ensureWallet(tx, lockedPayment.payerUserId);
    const reference = generateTransactionReference();
    const transaction = await tx.transaction.create({
      data: {
        reference,
        idempotencyKey: input.idempotencyKey,
        type: "REFUND",
        status: "PROCESSING",
        currencyCode: lockedPayment.transaction.currencyCode,
        amount,
        feeAmount: 0,
        usdEquivalentAmount: risk.amountUsd,
        description: input.reason || "Merchant payment refund",
        senderUserId: input.businessOwnerUserId,
        recipientUserId: lockedPayment.payerUserId,
        merchantAccountId: lockedPayment.businessAccountId
      }
    });
    await tx.riskDecision.update({
      where: { id: risk.decisionId },
      data: { transactionId: transaction.id }
    });

    await debitAvailable(tx, {
      walletId: merchantWallet.id,
      currencyCode: transaction.currencyCode,
      amount,
      transactionId: transaction.id
    });
    await creditAvailable(tx, {
      walletId: payerWallet.id,
      currencyCode: transaction.currencyCode,
      amount,
      transactionId: transaction.id
    });

    const merchantLiability = await getUserWalletLiabilityAccount(
      tx, input.businessOwnerUserId, transaction.currencyCode
    );
    const payerLiability = await getUserWalletLiabilityAccount(
      tx, lockedPayment.payerUserId, transaction.currencyCode
    );
    await postJournal(tx, {
      transactionId: transaction.id,
      description: "SawaPay merchant refund",
      metadata: {
        originalTransactionId: input.originalTransactionId,
        originalReference: lockedPayment.transaction.reference
      },
      lines: [
        { ledgerAccountId: merchantLiability.id, direction: "DEBIT", amount },
        { ledgerAccountId: payerLiability.id, direction: "CREDIT", amount }
      ]
    });

    await tx.refund.create({
      data: {
        refundTransactionId: transaction.id,
        originalTransactionId: input.originalTransactionId,
        businessAccountId: lockedPayment.businessAccountId,
        payerUserId: lockedPayment.payerUserId,
        amount,
        reason: input.reason
      }
    });
    const completed = await tx.transaction.update({
      where: { id: transaction.id },
      data: { status: "COMPLETED", completedAt: new Date() }
    });
    await writeAuditLog({
      actorType: "user",
      actorId: input.businessOwnerUserId,
      action: "merchant_payment.refunded",
      targetType: "Transaction",
      targetId: completed.id,
      metadata: {
        originalTransactionId: input.originalTransactionId,
        originalReference: lockedPayment.transaction.reference,
        amount: amount.toString(),
        currencyCode: transaction.currencyCode
      }
    }, tx);

    return {
      merchantUserId: input.businessOwnerUserId,
      payerUserId: lockedPayment.payerUserId,
      transactionId: completed.id,
      reference: completed.reference,
      status: completed.status,
      amount: amount.toString(),
      currencyCode: completed.currencyCode,
      originalTransactionId: input.originalTransactionId,
      remainingRefundable: remaining.sub(amount).toString()
    };
  }, { isolationLevel: "Serializable" });

  await Promise.all([
    createNotification({
      userId: result.payerUserId,
      category: "transaction",
      title: "Refund received",
      body: result.amount + " " + result.currencyCode + " was refunded to your SawaPay wallet. Reference " + result.reference + ".",
      email: true
    }),
    createNotification({
      userId: result.merchantUserId,
      category: "transaction",
      title: "Refund completed",
      body: "Refund " + result.reference + " completed for " + result.amount + " " + result.currencyCode + ".",
      email: true
    })
  ]).catch((error) => console.error("refund notification enqueue failed", error));

  const checkout = await prisma.checkoutSession.findUnique({
    where: { transactionId: input.originalTransactionId },
    select: { applicationId: true, id: true }
  });
  if (checkout?.applicationId) {
    await enqueueApplicationEvent({
      applicationId: checkout.applicationId,
      transactionId: result.transactionId,
      eventType: "payment.refunded",
      payload: {
        checkoutSessionId: checkout.id,
        refundTransactionId: result.transactionId,
        originalTransactionId: input.originalTransactionId,
        reference: result.reference,
        amount: result.amount,
        currency: result.currencyCode,
        status: result.status
      }
    }).catch((error) => console.error("refund webhook enqueue failed", error));
  }
  return result;
}
