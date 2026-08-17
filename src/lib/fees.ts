import { Decimal } from "@prisma/client/runtime/library";

// These rates are business rules defined in the SawaPay specification
// (section 83, rules 10-13). Fees are ALWAYS computed server-side —
// a client-submitted fee value is never trusted (spec section 15).
export const FEE_RATES = {
  STANDARD_TRANSFER: new Decimal("0.035"), // 3.5%
  CROSS_BORDER_TRANSFER: new Decimal("0.045"), // 4.5%
  MERCHANT_PAYMENT: new Decimal("0.02"), // 2%
  WITHDRAWAL: new Decimal("0.035") // 3.5%
} as const;

export type FeeKind = keyof typeof FEE_RATES;

export interface FeeCalculation {
  amount: Decimal;
  feeRate: Decimal;
  feeAmount: Decimal;
  totalDebit: Decimal; // amount + fee, what leaves the sender's wallet
  recipientAmount: Decimal; // what the recipient/merchant actually gets
}

export function calculateFee(kind: FeeKind, amount: Decimal | string | number): FeeCalculation {
  const amt = amount instanceof Decimal ? amount : new Decimal(amount);
  if (amt.lte(0)) {
    throw new Error("Amount must be positive");
  }
  const feeRate = FEE_RATES[kind];

  if (kind === "MERCHANT_PAYMENT") {
    // Merchant fee is deducted from the merchant's settlement, not
    // added on top of what the customer pays (spec section 7 & 29).
    const feeAmount = amt.mul(feeRate);
    return {
      amount: amt,
      feeRate,
      feeAmount,
      totalDebit: amt,
      recipientAmount: amt.sub(feeAmount)
    };
  }

  // Transfers and withdrawals: fee is added on top of the amount and
  // charged to the sender (spec sections 8 & 18).
  const feeAmount = amt.mul(feeRate);
  return {
    amount: amt,
    feeRate,
    feeAmount,
    totalDebit: amt.add(feeAmount),
    recipientAmount: amt
  };
}
