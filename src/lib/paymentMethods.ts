import "server-only";
import { prisma } from "@/lib/db";
import { getServerEnv } from "@/lib/config/env";

export interface AvailableProvider {
  key: string;
  displayName: string;
  currencies: string[];
}

function groupProviders(rows: Array<{ currencyCode: string; providerConfig: { key: string; displayName: string } }>): AvailableProvider[] {
  const grouped = new Map<string, AvailableProvider>();
  for (const row of rows) {
    const existing = grouped.get(row.providerConfig.key);
    if (existing) {
      if (!existing.currencies.includes(row.currencyCode)) existing.currencies.push(row.currencyCode);
    } else {
      grouped.set(row.providerConfig.key, {
        key: row.providerConfig.key,
        displayName: row.providerConfig.displayName,
        currencies: [row.currencyCode]
      });
    }
  }
  return Array.from(grouped.values()).map((provider) => ({
    ...provider,
    currencies: provider.currencies.sort()
  }));
}

async function availableMobileProviders(userId: string, flow: "COLLECTION" | "PAYOUT") {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { countryCode: true } });
  if (!user?.countryCode) return [];
  const production = getServerEnv().SAWAPAY_ENVIRONMENT === "production";
  const rows = await prisma.paymentRoute.findMany({
    where: {
      flow,
      isActive: true,
      health: { not: "DOWN" },
      OR: [{ countryCode: null }, { countryCode: user.countryCode }],
      providerConfig: {
        kind: "MOBILE_MONEY",
        status: production ? "LIVE" : { in: ["SANDBOX", "LIVE"] }
      }
    },
    select: {
      currencyCode: true,
      providerConfig: { select: { key: true, displayName: true } }
    },
    orderBy: [{ priority: "desc" }, { providerConfig: { displayName: "asc" } }]
  });
  return groupProviders(rows);
}

async function availableBankCurrencies(userId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { countryCode: true } });
  if (!user?.countryCode) return [];
  const rows = await prisma.bankSettlementAccount.findMany({
    where: { countryCode: user.countryCode, isActive: true },
    select: { currencyCode: true },
    orderBy: { currencyCode: "asc" }
  });
  return Array.from(new Set(rows.map((row) => row.currencyCode)));
}

export async function getDepositMethods(userId: string) {
  const [mobileProviders, bankCurrencies] = await Promise.all([
    availableMobileProviders(userId, "COLLECTION"),
    availableBankCurrencies(userId)
  ]);
  return { mobileProviders, bankCurrencies };
}

export async function getWithdrawalMethods(userId: string) {
  const [mobileProviders, bankCurrencies] = await Promise.all([
    availableMobileProviders(userId, "PAYOUT"),
    availableBankCurrencies(userId)
  ]);
  return { mobileProviders, bankCurrencies };
}
