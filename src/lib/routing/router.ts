import "server-only";
import { Decimal } from "@prisma/client/runtime/library";
import type { PaymentFlow, PaymentRoute, PaymentProviderConfig } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getProvider } from "@/lib/providers/registry";
import type { MoneyMovementProvider } from "@/lib/providers/types";
import { LedgerError } from "@/lib/financial/errors";

type RouteWithProvider = PaymentRoute & { providerConfig: PaymentProviderConfig };

export interface RouteRequest {
  flow: PaymentFlow;
  currencyCode: string;
  amount: Decimal | string | number;
  countryCode?: string | null;
  preferredProviderKey?: string | null;
}

export interface RankedRoute {
  route: RouteWithProvider;
  score: number;
  reason: string;
}

function routeEligible(
  route: RouteWithProvider,
  request: RouteRequest,
  runtimeProviderAvailable: (providerKey: string) => boolean
) {
  const amount = new Decimal(request.amount);
  if (!route.isActive || route.health === "DOWN") return false;
  if (route.providerConfig.status === "DISABLED") return false;
  if (route.flow !== request.flow || route.currencyCode !== request.currencyCode) return false;
  if (route.countryCode && route.countryCode !== (request.countryCode ?? null)) return false;
  if (route.minAmount && amount.lt(route.minAmount)) return false;
  if (route.maxAmount && amount.gt(route.maxAmount)) return false;
  if (
    request.preferredProviderKey &&
    route.providerConfig.key !== request.preferredProviderKey
  ) return false;
  return runtimeProviderAvailable(route.providerConfig.key);
}

export function rankRouteCandidates(
  routes: RouteWithProvider[],
  request: RouteRequest,
  runtimeProviderAvailable: (providerKey: string) => boolean
): RankedRoute[] {
  return routes
    .filter((route) => routeEligible(route, request, runtimeProviderAvailable))
    .map((route) => {
      const healthPenalty = route.health === "DEGRADED" ? 20_000 : route.health === "UNKNOWN" ? 5_000 : 0;
      const latencyPenalty = Math.min(route.averageLatencyMs ?? 0, 10_000);
      const costPenalty = route.providerCostBps * 20;
      const score =
        route.priority * 10_000 +
        route.successRateBps * 2 -
        healthPenalty -
        latencyPenalty -
        costPenalty;
      return {
        route,
        score,
        reason:
          "priority=" + route.priority +
          ", successRateBps=" + route.successRateBps +
          ", health=" + route.health +
          ", providerCostBps=" + route.providerCostBps +
          ", latencyMs=" + (route.averageLatencyMs ?? "unknown")
      };
    })
    .sort((a, b) => b.score - a.score);
}

export async function selectPaymentRoute(
  request: RouteRequest
): Promise<{ ranked: RankedRoute; provider: MoneyMovementProvider }> {
  const routes = await prisma.paymentRoute.findMany({
    where: {
      flow: request.flow,
      currencyCode: request.currencyCode,
      isActive: true
    },
    include: { providerConfig: true }
  });

  const ranked = rankRouteCandidates(routes, request, (providerKey) => {
    const provider = getProvider(providerKey);
    return Boolean(provider && provider.getStatus().state !== "NOT_CONFIGURED");
  });

  const selected = ranked[0];
  if (!selected) {
    throw new LedgerError(
      "PAYMENT_ROUTE_UNAVAILABLE",
      "No configured payment rail is currently eligible for this transaction."
    );
  }

  const provider = getProvider(selected.route.providerConfig.key);
  if (!provider || provider.getStatus().state === "NOT_CONFIGURED") {
    throw new LedgerError(
      "PAYMENT_ROUTE_UNAVAILABLE",
      "The selected payment rail is not configured."
    );
  }

  return { ranked: selected, provider };
}

export async function persistRoutingDecision(
  transactionId: string,
  ranked: RankedRoute
) {
  return prisma.routingDecision.create({
    data: {
      transactionId,
      paymentRouteId: ranked.route.id,
      providerKey: ranked.route.providerConfig.key,
      flow: ranked.route.flow,
      score: ranked.score,
      reason: ranked.reason
    }
  });
}
