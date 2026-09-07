import "server-only";
import { Decimal } from "@prisma/client/runtime/library";
import type { Prisma } from "@prisma/client";
import { normalizeMoney } from "@/lib/core/money";
import { LedgerError } from "@/lib/financial/errors";

export async function toUsdEquivalent(
  tx: Prisma.TransactionClient,
  amount: Decimal,
  currencyCode: string
): Promise<Decimal> {
  if (currencyCode === "USD") return normalizeMoney(amount, "USD");

  const direct = await tx.exchangeRate.findFirst({
    where: {
      baseCurrencyCode: currencyCode,
      quoteCurrencyCode: "USD",
      isActive: true
    },
    orderBy: { createdAt: "desc" }
  });
  if (direct) {
    const rate = Decimal.max(direct.buyRate, direct.sellRate);
    return normalizeMoney(amount.mul(rate), "USD");
  }

  const inverse = await tx.exchangeRate.findFirst({
    where: {
      baseCurrencyCode: "USD",
      quoteCurrencyCode: currencyCode,
      isActive: true
    },
    orderBy: { createdAt: "desc" }
  });
  if (inverse) {
    const denominator = Decimal.min(inverse.buyRate, inverse.sellRate);
    if (denominator.lte(0)) {
      throw new LedgerError("USD_RATE_UNAVAILABLE", "A valid USD conversion rate is unavailable.");
    }
    return normalizeMoney(amount.div(denominator), "USD");
  }

  throw new LedgerError(
    "USD_RATE_UNAVAILABLE",
    "A USD conversion rate is required before this transaction can be processed."
  );
}
