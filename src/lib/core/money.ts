import { Decimal } from "@prisma/client/runtime/library";
import { SUPPORTED_CURRENCIES } from "@/lib/currency";
import { SawaPayError } from "@/lib/core/errors";

export type MoneyInput = Decimal | string | number;

export function decimal(value: MoneyInput): Decimal {
  try {
    return value instanceof Decimal ? value : new Decimal(value);
  } catch (cause) {
    throw new SawaPayError({
      code: "INVALID_MONEY_VALUE",
      message: "Money value is not a valid decimal amount.",
      cause
    });
  }
}

export function currencyDecimals(currencyCode: string): number {
  const currency = SUPPORTED_CURRENCIES.find((item) => item.code === currencyCode);
  if (!currency) {
    throw new SawaPayError({
      code: "UNSUPPORTED_CURRENCY",
      message: `Currency ${currencyCode} is not supported.`
    });
  }
  return currency.decimals;
}

export function normalizeMoney(value: MoneyInput, currencyCode: string): Decimal {
  return decimal(value).toDecimalPlaces(currencyDecimals(currencyCode), Decimal.ROUND_HALF_UP);
}

export function positiveMoney(value: MoneyInput, currencyCode: string): Decimal {
  const amount = normalizeMoney(value, currencyCode);
  if (amount.lte(0)) {
    throw new SawaPayError({ code: "INVALID_AMOUNT", message: "Amount must be greater than zero." });
  }
  return amount;
}

export function toMinorUnits(value: MoneyInput, currencyCode: string): bigint {
  const decimals = currencyDecimals(currencyCode);
  return BigInt(normalizeMoney(value, currencyCode).mul(new Decimal(10).pow(decimals)).toFixed(0));
}

export function fromMinorUnits(value: bigint, currencyCode: string): Decimal {
  const decimals = currencyDecimals(currencyCode);
  return new Decimal(value.toString()).div(new Decimal(10).pow(decimals));
}
