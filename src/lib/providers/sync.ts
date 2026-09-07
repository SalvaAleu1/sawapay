import "server-only";
import { prisma } from "@/lib/db";
import { getProvider } from "@/lib/providers/registry";
import { LedgerError } from "@/lib/financial/errors";
import { confirmDeposit, failPendingDeposit } from "@/lib/deposits";
import { completeWithdrawal, reverseWithdrawal } from "@/lib/withdrawals";

export async function refreshProviderMovement(
  transactionId: string,
  options: { callbackReceived?: boolean } = {}
) {
  const movement = await prisma.providerMovement.findUnique({
    where: { transactionId },
    include: { transaction: true }
  });
  if (!movement) throw new LedgerError("PROVIDER_MOVEMENT_NOT_FOUND", "Provider movement not found.");
  if (movement.status === "COMPLETED" || movement.transaction.status === "COMPLETED") {
    return movement;
  }
  if (!movement.providerReference) {
    throw new LedgerError("PROVIDER_REFERENCE_MISSING", "Provider reference is not available yet.");
  }

  const provider = getProvider(movement.providerKey);
  if (!provider) {
    throw new LedgerError("PAYMENT_PROVIDER_UNAVAILABLE", "Payment provider adapter is unavailable.");
  }

  const result =
    movement.flow === "COLLECTION"
      ? await provider.getCollectionStatus(movement.providerReference)
      : await provider.getPayoutStatus(movement.providerReference);

  await prisma.providerMovement.update({
    where: { id: movement.id },
    data: {
      providerStatus: result.providerStatus,
      status:
        result.status === "COMPLETED"
          ? "COMPLETED"
          : result.status === "FAILED"
            ? "FAILED"
            : "PENDING",
      lastPolledAt: new Date(),
      callbackReceivedAt: options.callbackReceived ? new Date() : movement.callbackReceivedAt,
      rawResponse: result.raw ? JSON.parse(JSON.stringify(result.raw)) : undefined
    }
  });

  if (result.status === "COMPLETED") {
    if (movement.flow === "COLLECTION") {
      await confirmDeposit(transactionId, movement.providerReference);
    } else {
      await completeWithdrawal(transactionId, movement.providerReference);
    }
  } else if (result.status === "FAILED") {
    const reason = `${movement.providerKey} reported ${result.providerStatus}`;
    if (movement.flow === "COLLECTION") {
      await failPendingDeposit(transactionId, reason);
    } else {
      await reverseWithdrawal(transactionId, reason);
    }
  }

  return prisma.providerMovement.findUniqueOrThrow({ where: { id: movement.id } });
}

export async function refreshPendingProviderMovements(limit = 50) {
  const pending = await prisma.providerMovement.findMany({
    where: {
      status: { in: ["PENDING", "PROCESSING"] },
      providerReference: { not: null }
    },
    orderBy: { updatedAt: "asc" },
    take: Math.min(Math.max(limit, 1), 100)
  });

  const results: Array<{ transactionId: string; ok: boolean; error?: string }> = [];
  for (const movement of pending) {
    try {
      await refreshProviderMovement(movement.transactionId);
      results.push({ transactionId: movement.transactionId, ok: true });
    } catch (error) {
      results.push({
        transactionId: movement.transactionId,
        ok: false,
        error: error instanceof Error ? error.message : "Unknown provider sync error"
      });
    }
  }
  return results;
}
