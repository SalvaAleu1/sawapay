import "server-only";
import { prisma } from "@/lib/db";
import { payMerchant } from "@/lib/ledger";
import { LedgerError } from "@/lib/financial/errors";
import { createNotification } from "@/lib/notifications";

export async function payPaymentLink(input: {
  slug: string;
  payerUserId: string;
  attemptId: string;
}) {
  const link = await prisma.paymentLink.findUnique({
    where: { slug: input.slug },
    include: { businessAccount: true }
  });
  if (!link || !link.isActive || (link.expiresAt && link.expiresAt <= new Date())) {
    throw new LedgerError("PAYMENT_LINK_UNAVAILABLE", "Payment link is not available.");
  }
  if (link.businessAccount.userId === input.payerUserId) {
    throw new LedgerError("INVALID_MERCHANT", "You cannot pay your own payment link.");
  }
  if (!link.businessAccount.merchantCode || link.businessAccount.kybStatus !== "APPROVED") {
    throw new LedgerError("MERCHANT_NOT_ACTIVE", "This merchant is not currently verified to accept payments.");
  }

  const result = await payMerchant({
    payerUserId: input.payerUserId,
    merchantCode: link.businessAccount.merchantCode,
    currencyCode: link.currencyCode,
    amount: link.amount,
    description: link.title,
    idempotencyKey: "payment-link:" + link.id + ":" + input.attemptId
  });

  let firstRecord = false;
  try {
    await prisma.paymentLinkPayment.create({
      data: {
        paymentLinkId: link.id,
        transactionId: result.transactionId,
        payerUserId: input.payerUserId
      }
    });
    firstRecord = true;
  } catch (error) {
    const existing = await prisma.paymentLinkPayment.findUnique({
      where: { transactionId: result.transactionId }
    });
    if (!existing) throw error;
  }

  if (firstRecord) {
    await Promise.all([
      createNotification({
        userId: input.payerUserId,
        category: "transaction",
        title: "Payment completed",
        body: "Your payment for " + link.title + " was completed. Reference " + result.reference + ".",
        email: true
      }),
      createNotification({
        userId: link.businessAccount.userId,
        category: "transaction",
        title: "Payment received",
        body: "You received " + link.amount.toString() + " " + link.currencyCode + " for " + link.title + ". Reference " + result.reference + ".",
        email: true
      })
    ]).catch((error) => console.error("payment-link notification enqueue failed", error));
  }

  return {
    ...result,
    amount: link.amount.toString(),
    currencyCode: link.currencyCode,
    title: link.title,
    paymentLinkId: link.id
  };
}
