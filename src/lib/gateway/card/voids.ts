import "server-only";
import { prisma } from "@/lib/db";
import { LedgerError } from "@/lib/financial/errors";
import { getCardProvider } from "@/lib/gateway/card/registry";
import { writeAuditLog } from "@/lib/audit";
import { enqueueApplicationEvent } from "@/lib/webhooks/delivery";

export async function voidCardPayment(input: {
  businessOwnerUserId: string;
  transactionId: string;
}) {
  const transaction = await prisma.transaction.findUnique({
    where: { id: input.transactionId },
    include: { providerMovement: true }
  });
  if (
    !transaction ||
    transaction.type !== "MERCHANT_PAYMENT" ||
    transaction.providerKind !== "CARD" ||
    !transaction.merchantAccountId ||
    !transaction.providerMovement
  ) {
    throw new LedgerError("CARD_PAYMENT_NOT_FOUND", "Card payment was not found.");
  }
  const business = await prisma.businessAccount.findUnique({
    where: { id: transaction.merchantAccountId }
  });
  if (!business || business.userId !== input.businessOwnerUserId) {
    throw new LedgerError("VOID_FORBIDDEN", "You can void only card payments received by your business.");
  }
  if (transaction.status === "CANCELLED") {
    return { transactionId: transaction.id, reference: transaction.reference, status: transaction.status };
  }
  if (transaction.status === "COMPLETED") {
    throw new LedgerError("PAYMENT_ALREADY_CAPTURED", "This card payment has already completed. Use a refund instead.");
  }
  if (!["PENDING", "PROCESSING"].includes(transaction.status)) {
    throw new LedgerError("PAYMENT_NOT_VOIDABLE", "This card payment cannot be voided in its current state.");
  }
  const providerReference = transaction.providerMovement.providerReference;
  if (!providerReference) {
    throw new LedgerError("PAYMENT_NOT_VOIDABLE", "The card provider has not issued a payment reference yet.");
  }
  const provider = getCardProvider(transaction.providerMovement.providerKey);
  if (!provider || provider.getStatus().state === "NOT_CONFIGURED") {
    throw new LedgerError("CARD_PROVIDER_UNAVAILABLE", "The card provider is not currently available.");
  }
  if (!provider.voidPayment) {
    throw new LedgerError("VOID_NOT_SUPPORTED", "The card provider does not support payment voids through SawaPay.");
  }

  const response = await provider.voidPayment({
    providerReference,
    merchantReference: transaction.reference
  });

  const result = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "Transaction" WHERE "id" = ${transaction.id} FOR UPDATE`;
    const current = await tx.transaction.findUnique({ where: { id: transaction.id } });
    if (!current) throw new LedgerError("CARD_PAYMENT_NOT_FOUND", "Card payment was not found.");
    if (current.status === "COMPLETED") {
      return { status: current.status, checkoutId: null as string | null, applicationId: null as string | null };
    }

    const nextStatus = response.status === "CANCELLED" ? "CANCELLED" : "PROCESSING";
    await tx.transaction.update({
      where: { id: current.id },
      data: {
        status: nextStatus,
        failureReason: response.status === "CANCELLED" ? "Card payment was voided before capture." : null
      }
    });
    await tx.providerMovement.update({
      where: { transactionId: current.id },
      data: {
        status: nextStatus,
        providerStatus: response.status === "CANCELLED" ? "VOIDED" : "VOID_PENDING"
      }
    });

    const checkout = await tx.checkoutSession.findUnique({ where: { transactionId: current.id } });
    if (checkout && response.status === "CANCELLED") {
      await tx.checkoutSession.update({
        where: { id: checkout.id },
        data: { status: "CREATED", transactionId: null }
      });
    }
    await writeAuditLog(
      {
        actorType: "user",
        actorId: input.businessOwnerUserId,
        action: response.status === "CANCELLED" ? "card_payment.voided" : "card_payment.void_pending",
        targetType: "Transaction",
        targetId: current.id,
        metadata: {
          providerKey: transaction.providerMovement!.providerKey,
          providerReference
        }
      },
      tx
    );
    return {
      status: nextStatus,
      checkoutId: checkout?.id ?? null,
      applicationId: checkout?.applicationId ?? null
    };
  });

  if (result.applicationId && result.checkoutId && result.status === "CANCELLED") {
    await enqueueApplicationEvent({
      applicationId: result.applicationId,
      transactionId: transaction.id,
      eventType: "checkout.cancelled",
      payload: {
        checkoutSessionId: result.checkoutId,
        transactionId: transaction.id,
        reference: transaction.reference,
        status: result.status,
        paymentMethod: "card"
      }
    }).catch((error) => console.error("card void webhook enqueue failed", error));
  }

  return { transactionId: transaction.id, reference: transaction.reference, status: result.status };
}
