import "server-only";
import { Decimal } from "@prisma/client/runtime/library";
import type { PaymentProviderConfig, PaymentRoute } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getServerEnv } from "@/lib/config/env";
import { getCardProvider } from "@/lib/gateway/card/registry";
import type { HostedCardProvider } from "@/lib/gateway/card/types";
import { LedgerError } from "@/lib/financial/errors";

type CardRoute = PaymentRoute & { providerConfig: PaymentProviderConfig };

export interface CardRouteRequest {
  currencyCode: string;
  amount: Decimal | string | number;
  merchantCountryCode?: string | null;
  preferredProviderKey?: string | null;
}

export interface SelectedCardRoute {
  route: CardRoute;
  provider: HostedCardProvider;
  score: number;
  reason: string;
}

function eligible(route: CardRoute, request: CardRouteRequest) {
  const amount = new Decimal(request.amount);
  if (!route.isActive || route.health === "DOWN") return false;
  if (route.providerConfig.kind !== "CARD") return false;
  if (route.flow !== "COLLECTION" || route.currencyCode !== request.currencyCode) return false;
  if (route.countryCode && route.countryCode !== (request.merchantCountryCode ?? null)) return false;
  if (route.minAmount && amount.lt(route.minAmount)) return false;
  if (route.maxAmount && amount.gt(route.maxAmount)) return false;
  if (request.preferredProviderKey && route.providerConfig.key !== request.preferredProviderKey) return false;

  const production = getServerEnv().SAWAPAY_ENVIRONMENT === "production";
  if (production && route.providerConfig.status !== "LIVE") return false;
  if (!production && !["SANDBOX", "LIVE"].includes(route.providerConfig.status)) return false;

  const provider = getCardProvider(route.providerConfig.key);
  return Boolean(provider && provider.getStatus().state !== "NOT_CONFIGURED");
}

function scoreRoute(route: CardRoute) {
  const healthPenalty = route.health === "DEGRADED" ? 20_000 : route.health === "UNKNOWN" ? 5_000 : 0;
  const latencyPenalty = Math.min(route.averageLatencyMs ?? 0, 10_000);
  const costPenalty = route.providerCostBps * 20;
  return route.priority * 10_000 + route.successRateBps * 2 - healthPenalty - latencyPenalty - costPenalty;
}

export async function findHostedCardRoute(request: CardRouteRequest): Promise<SelectedCardRoute | null> {
  const routes = await prisma.paymentRoute.findMany({
    where: {
      flow: "COLLECTION",
      currencyCode: request.currencyCode,
      isActive: true,
      providerConfig: { kind: "CARD" }
    },
    include: { providerConfig: true }
  });

  const selected = routes
    .filter((route) => eligible(route, request))
    .map((route) => ({ route, score: scoreRoute(route) }))
    .sort((a, b) => b.score - a.score)[0];

  if (!selected) return null;
  const provider = getCardProvider(selected.route.providerConfig.key);
  if (!provider) return null;

  return {
    ...selected,
    provider,
    reason:
      `priority=${selected.route.priority}, ` +
      `successRateBps=${selected.route.successRateBps}, ` +
      `health=${selected.route.health}, ` +
      `providerCostBps=${selected.route.providerCostBps}, ` +
      `latencyMs=${selected.route.averageLatencyMs ?? "unknown"}`
  };
}

export async function requireHostedCardRoute(request: CardRouteRequest): Promise<SelectedCardRoute> {
  const selected = await findHostedCardRoute(request);
  if (!selected) {
    throw new LedgerError(
      "CARD_ROUTE_UNAVAILABLE",
      "Card payment is not currently available for this checkout."
    );
  }
  return selected;
}
