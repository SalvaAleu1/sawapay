import "server-only";
import { Decimal } from "@prisma/client/runtime/library";
import { prisma } from "@/lib/db";
import { positiveMoney } from "@/lib/core/money";
import { cardSettlementAmounts } from "@/lib/gateway/card/accounting";
import { writeAuditLog } from "@/lib/audit";

export interface CardSettlementRecord {
  providerKey: string;
  providerReference: string;
  externalReference: string;
  kind: "PAYMENT" | "REFUND";
  status: "SETTLED" | "REVERSED";
  amount: string;
  currencyCode: string;
  settledAt?: string | null;
}

export async function reconcileCardSettlementRecord(record: CardSettlementRecord) {
  const movement = await prisma.providerMovement.findFirst({
    where: {
      providerKey: record.providerKey,
      providerReference: record.providerReference
    },
    include: {
      transaction: { include: { pricingQuote: true } }
    }
  });

  if (!movement) {
    await writeAuditLog({
      actorType: "system",
      action: "card_reconciliation.exception",
      targetType: "ProviderMovement",
      metadata: {
        reason: "provider_reference_not_found",
        providerKey: record.providerKey,
        providerReference: record.providerReference,
        externalReference: record.externalReference,
        amount: record.amount,
        currency: record.currencyCode,
        kind: record.kind,
        status: record.status
      }
    });
    return { status: "EXCEPTION" as const, reason: "provider_reference_not_found", transactionId: null };
  }

  const transaction = movement.transaction;
  const expectedKind = transaction.type === "REFUND" ? "REFUND" : "PAYMENT";
  let expectedAmount = new Decimal(transaction.amount);
  if (expectedKind === "PAYMENT" && transaction.pricingQuote) {
    expectedAmount = cardSettlementAmounts(
      transaction.amount,
      transaction.pricingQuote.feeAmount,
      transaction.pricingQuote.chargeMode
    ).customerCharge;
  }

  let receivedAmount: Decimal;
  try {
    receivedAmount = positiveMoney(record.amount, transaction.currencyCode);
  } catch {
    receivedAmount = new Decimal(-1);
  }
  const reasons: string[] = [];
  if (expectedKind !== record.kind) reasons.push("movement_kind_mismatch");
  if (transaction.status !== "COMPLETED") reasons.push("transaction_not_completed");
  if (record.status !== "SETTLED") reasons.push("provider_record_reversed");
  if (record.currencyCode.toUpperCase() !== transaction.currencyCode) reasons.push("currency_mismatch");
  if (!receivedAmount.eq(expectedAmount)) reasons.push("amount_mismatch");

  const status = reasons.length ? "EXCEPTION" as const : "MATCHED" as const;
  await writeAuditLog({
    actorType: "system",
    action: status === "MATCHED" ? "card_reconciliation.matched" : "card_reconciliation.exception",
    targetType: "Transaction",
    targetId: transaction.id,
    metadata: {
      providerKey: record.providerKey,
      providerReference: record.providerReference,
      externalReference: record.externalReference,
      kind: record.kind,
      providerStatus: record.status,
      expectedAmount: expectedAmount.toString(),
      receivedAmount: record.amount,
      expectedCurrency: transaction.currencyCode,
      receivedCurrency: record.currencyCode.toUpperCase(),
      settledAt: record.settledAt ?? null,
      reasons
    }
  });

  return {
    status,
    reason: reasons.join(",") || null,
    transactionId: transaction.id,
    reference: transaction.reference
  };
}

export async function auditCardGatewayIntegrity(limit = 100) {
  const rows = await prisma.providerMovement.findMany({
    where: {
      providerConfig: undefined,
      transaction: { providerKind: "CARD" }
    },
    include: {
      transaction: {
        include: {
          journalEntries: true,
          pricingQuote: true
        }
      }
    },
    orderBy: { updatedAt: "desc" },
    take: Math.min(Math.max(limit, 1), 500)
  });

  const exceptions = rows.flatMap((movement) => {
    const reasons: string[] = [];
    if (movement.status === "COMPLETED" && movement.transaction.status !== "COMPLETED") {
      reasons.push("provider_complete_transaction_not_complete");
    }
    if (movement.transaction.status === "COMPLETED" && movement.status !== "COMPLETED") {
      reasons.push("transaction_complete_provider_not_complete");
    }
    if (movement.transaction.status === "COMPLETED" && movement.transaction.journalEntries.length === 0) {
      reasons.push("completed_transaction_missing_journal");
    }
    if (movement.transaction.type === "MERCHANT_PAYMENT" && !movement.transaction.pricingQuote) {
      reasons.push("card_payment_missing_pricing_quote");
    }
    return reasons.length
      ? [{ transactionId: movement.transactionId, providerKey: movement.providerKey, reasons }]
      : [];
  });

  return { checked: rows.length, exceptions };
}
