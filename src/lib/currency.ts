// Regional currency configuration for SawaPay's East African footprint.
// This is config, not a source of live exchange rates — actual rates
// live in the ExchangeRate table and are set by admins (see
// src/lib/ledger.ts and the admin exchange-rate routes).

export interface CurrencyDefinition {
  code: string;
  name: string;
  symbol: string;
  decimals: number;
  isSettlement?: boolean;
}

export const SUPPORTED_CURRENCIES: CurrencyDefinition[] = [
  { code: "SSP", name: "South Sudanese Pound", symbol: "SSP", decimals: 2 },
  { code: "UGX", name: "Ugandan Shilling", symbol: "USh", decimals: 0 },
  { code: "KES", name: "Kenyan Shilling", symbol: "KSh", decimals: 2 },
  { code: "TZS", name: "Tanzanian Shilling", symbol: "TSh", decimals: 0 },
  { code: "RWF", name: "Rwandan Franc", symbol: "FRw", decimals: 0 },
  { code: "BIF", name: "Burundian Franc", symbol: "FBu", decimals: 0 },
  { code: "CDF", name: "Congolese Franc", symbol: "FC", decimals: 2 },
  { code: "SOS", name: "Somali Shilling", symbol: "Sh", decimals: 2 },
  { code: "USD", name: "US Dollar", symbol: "$", decimals: 2, isSettlement: true }
];

export function formatAmount(amount: number | string, currencyCode: string): string {
  const def = SUPPORTED_CURRENCIES.find((c) => c.code === currencyCode);
  const decimals = def?.decimals ?? 2;
  const value = typeof amount === "string" ? Number(amount) : amount;
  const formatted = value.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  });
  return `${def?.symbol ?? currencyCode} ${formatted}`;
}

export function isSupportedCurrency(code: string): boolean {
  return SUPPORTED_CURRENCIES.some((c) => c.code === code);
}
