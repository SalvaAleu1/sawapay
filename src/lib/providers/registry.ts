import { mtnMomoProvider } from "@/lib/providers/mtnMomo";
import type { MoneyMovementProvider, ProviderStatusInfo } from "@/lib/providers/types";

const providers: Record<string, MoneyMovementProvider> = {
  mtn_momo: mtnMomoProvider
};

export function getProvider(key: string): MoneyMovementProvider | null {
  return providers[key] ?? null;
}

export function listProviderStatuses(): ProviderStatusInfo[] {
  return Object.values(providers).map((p) => p.getStatus());
}
