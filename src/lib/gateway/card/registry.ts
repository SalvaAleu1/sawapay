import "server-only";
import type { HostedCardProvider } from "@/lib/gateway/card/types";
import type { ProviderStatusInfo } from "@/lib/providers/types";

const cardProviders = new Map<string, HostedCardProvider>();

/**
 * Provider modules register only when their SDK/credentials are intentionally
 * configured. An empty registry is a valid production state: card checkout is
 * then unavailable rather than simulated.
 */
export function registerCardProvider(provider: HostedCardProvider) {
  if (cardProviders.has(provider.key)) {
    throw new Error(`Card provider "${provider.key}" is already registered.`);
  }
  cardProviders.set(provider.key, provider);
}

export function getCardProvider(key: string): HostedCardProvider | null {
  return cardProviders.get(key) ?? null;
}

export function listCardProviderStatuses(): ProviderStatusInfo[] {
  return Array.from(cardProviders.values()).map((provider) => provider.getStatus());
}
