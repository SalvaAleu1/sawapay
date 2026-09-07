import "server-only";
import { Decimal } from "@prisma/client/runtime/library";
import type {
  PaymentRoute,
  PricingChargeMode,
  PricingOperation,
  Prisma
} from "@prisma/client";
import { normalizeMoney, positiveMoney } from "@/lib/core/money";
import { LedgerError } from "@/lib/financial/errors";

export interface PricingQuoteInput {
  operation: PricingOperation;
  currencyCode: string;
  amount: Decimal | string | number;
  countryCode?: string | null;
  providerKey?: string | null;
  route?: Pick<PaymentRoute, "providerCostBps" | "providerCostFlat"> | null;
  riskScore?: number;
}

export interface CalculatedPricingQuote {
  pricingRuleId: string;
  operation: PricingOperation;
  currencyCode: string;
  providerKey: string | null;
  amount: Decimal;
  providerCost: Decimal;
  networkCost: Decimal;
  operationalCost: Decimal;
  riskCost: Decimal;
  marginAmount: Decimal;
  feeAmount: Decimal;
  effectiveFeeBps: number;
  riskScore: number;
  chargeMode: PricingChargeMode;
  breakdown: Prisma.InputJsonValue;
}

function bpsAmount(amount: Decimal, bps: number, currencyCode: string) {
  return normalizeMoney(amount.mul(bps).div(10_000), currencyCode);
}

function specificity(rule: {
  providerKey: string | null;
  currencyCode: string | null;
  countryCode: string | null;
}) {
  return Number(Boolean(rule.providerKey)) * 4 +
    Number(Boolean(rule.currencyCode)) * 2 +
    Number(Boolean(rule.countryCode));
}

export async function calculatePricingQuote(
  tx: Prisma.TransactionClient,
  input: PricingQuoteInput
): Promise<CalculatedPricingQuote> {
  const amount = positiveMoney(input.amount, input.currencyCode);
  const now = new Date();
  const rules = await tx.pricingRule.findMany({
    where: {
      operation: input.operation,
      isActive: true,
      startsAt: { lte: now },
      OR: [{ endsAt: null }, { endsAt: { gt: now } }]
    }
  });

  const matching = rules
    .filter((rule) => !rule.providerKey || rule.providerKey === (input.providerKey ?? null))
    .filter((rule) => !rule.currencyCode || rule.currencyCode === input.currencyCode)
    .filter((rule) => !rule.countryCode || rule.countryCode === (input.countryCode ?? null))
    .sort((a, b) => (b.priority - a.priority) || (specificity(b) - specificity(a)));

  const rule = matching[0];
  if (!rule) {
    throw new LedgerError(
      "PRICING_RULE_UNAVAILABLE",
      "SawaPay pricing is not configured for this transaction."
    );
  }

  const riskScore = Math.max(0, Math.min(100, Math.round(input.riskScore ?? 0)));
  const providerCost = normalizeMoney(
    new Decimal(input.route?.providerCostFlat ?? 0)
      .add(amount.mul(input.route?.providerCostBps ?? 0).div(10_000)),
    input.currencyCode
  );
  const networkCost = bpsAmount(amount, rule.networkCostBps, input.currencyCode);
  const operationalCost = normalizeMoney(
    new Decimal(rule.operationalCostFlat).add(
      amount.mul(rule.operationalCostBps).div(10_000)
    ),
    input.currencyCode
  );
  const dynamicRiskBps = Math.round(rule.riskBufferMaxBps * (riskScore / 100));
  const riskCost = bpsAmount(amount, dynamicRiskBps, input.currencyCode);
  const marginAmount = bpsAmount(amount, rule.marginBps, input.currencyCode);

  const costFloor = providerCost
    .add(networkCost)
    .add(operationalCost)
    .add(riskCost)
    .add(marginAmount);

  const guardrailFloor = Decimal.max(
    new Decimal(rule.minimumFee ?? 0),
    amount.mul(rule.minimumEffectiveBps).div(10_000)
  );

  let fee = Decimal.max(costFloor, guardrailFloor);
  const percentageCeiling = amount.mul(rule.maximumEffectiveBps).div(10_000);
  const configuredCeiling = rule.maximumFee
    ? Decimal.min(percentageCeiling, new Decimal(rule.maximumFee))
    : percentageCeiling;

  if (costFloor.gt(configuredCeiling)) {
    throw new LedgerError(
      "PRICING_GUARDRAIL_CONFLICT",
      "Provider and operating costs exceed SawaPay's configured customer-price ceiling."
    );
  }

  fee = normalizeMoney(Decimal.min(fee, configuredCeiling), input.currencyCode);
  const effectiveFeeBps = amount.gt(0)
    ? Math.round(Number(fee.div(amount).mul(10_000).toFixed(0)))
    : 0;

  return {
    pricingRuleId: rule.id,
    operation: input.operation,
    currencyCode: input.currencyCode,
    providerKey: input.providerKey ?? null,
    amount,
    providerCost,
    networkCost,
    operationalCost,
    riskCost,
    marginAmount,
    feeAmount: fee,
    effectiveFeeBps,
    riskScore,
    chargeMode: rule.chargeMode,
    breakdown: {
      formulaVersion: "v1",
      providerCost: providerCost.toString(),
      networkCost: networkCost.toString(),
      operationalCost: operationalCost.toString(),
      dynamicRiskBps,
      riskCost: riskCost.toString(),
      marginAmount: marginAmount.toString(),
      minimumEffectiveBps: rule.minimumEffectiveBps,
      maximumEffectiveBps: rule.maximumEffectiveBps,
      effectiveFeeBps
    }
  };
}

export async function persistPricingQuote(
  tx: Prisma.TransactionClient,
  transactionId: string,
  quote: CalculatedPricingQuote
) {
  return tx.pricingQuote.create({
    data: {
      transactionId,
      pricingRuleId: quote.pricingRuleId,
      operation: quote.operation,
      currencyCode: quote.currencyCode,
      providerKey: quote.providerKey,
      amount: quote.amount,
      providerCost: quote.providerCost,
      networkCost: quote.networkCost,
      operationalCost: quote.operationalCost,
      riskCost: quote.riskCost,
      marginAmount: quote.marginAmount,
      feeAmount: quote.feeAmount,
      effectiveFeeBps: quote.effectiveFeeBps,
      riskScore: quote.riskScore,
      chargeMode: quote.chargeMode,
      breakdown: quote.breakdown
    }
  });
}

export function applyPricingCharge(
  quote: CalculatedPricingQuote
): { totalDebit: Decimal; recipientAmount: Decimal } {
  if (quote.chargeMode === "RECIPIENT_DEDUCTED") {
    const recipientAmount = quote.amount.sub(quote.feeAmount);
    if (recipientAmount.lte(0)) {
      throw new LedgerError("INVALID_FEE", "Fee cannot consume the transaction amount.");
    }
    return { totalDebit: quote.amount, recipientAmount };
  }
  if (quote.chargeMode === "PLATFORM_ABSORBED") {
    return { totalDebit: quote.amount, recipientAmount: quote.amount };
  }
  return {
    totalDebit: quote.amount.add(quote.feeAmount),
    recipientAmount: quote.amount
  };
}
