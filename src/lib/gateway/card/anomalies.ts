import "server-only";
import { prisma } from "@/lib/db";
import type { CardWebhookEvent } from "@/lib/gateway/card/types";
import { writeAuditLog } from "@/lib/audit";

export async function recordCardProviderStateConflict(input: {
  providerKey: string;
  transactionId: string;
  event: CardWebhookEvent;
}) {
  return prisma.$transaction(async (tx) => {
    const transaction = await tx.transaction.findUnique({
      where: { id: input.transactionId },
      select: {
        id: true,
        reference: true,
        status: true,
        merchantAccountId: true,
        senderUserId: true
      }
    });
    if (!transaction) return null;
    const business = transaction.merchantAccountId
      ? await tx.businessAccount.findUnique({
          where: { id: transaction.merchantAccountId },
          select: { id: true, userId: true }
        })
      : null;
    const existing = await tx.complianceCase.findFirst({
      where: {
        caseType: "FRAUD",
        providerReference: input.event.providerReference,
        title: "Card provider state conflict"
      }
    });
    const caseRecord = existing ?? await tx.complianceCase.create({
      data: {
        userId: business?.userId ?? transaction.senderUserId,
        businessAccountId: business?.id,
        caseType: "FRAUD",
        status: "ACTION_REQUIRED",
        riskLevel: "CRITICAL",
        title: "Card provider state conflict",
        reason: "A verified card-provider event contradicted a terminal SawaPay transaction state. Automatic money movement was stopped for reconciliation.",
        providerReference: input.event.providerReference,
        metadata: {
          transactionId: transaction.id,
          transactionReference: transaction.reference,
          transactionStatus: transaction.status,
          providerKey: input.providerKey,
          eventId: input.event.eventId,
          eventType: input.event.eventType,
          relatedProviderReference: input.event.relatedProviderReference ?? null,
          amount: input.event.amount ?? null,
          currency: input.event.currencyCode ?? null
        }
      }
    });
    await tx.providerMovement.updateMany({
      where: { transactionId: transaction.id, providerKey: input.providerKey },
      data: {
        providerStatus: `STATE_CONFLICT_${input.event.eventType}`,
        callbackReceivedAt: new Date()
      }
    });
    await writeAuditLog(
      {
        actorType: "system",
        action: "card_provider.state_conflict",
        targetType: "Transaction",
        targetId: transaction.id,
        metadata: {
          complianceCaseId: caseRecord.id,
          providerKey: input.providerKey,
          providerReference: input.event.providerReference,
          eventId: input.event.eventId,
          eventType: input.event.eventType,
          transactionStatus: transaction.status
        }
      },
      tx
    );
    return caseRecord;
  });
}
