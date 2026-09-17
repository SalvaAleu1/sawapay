import "server-only";
import { prisma } from "@/lib/db";
import { getServerEnv } from "@/lib/config/env";
import { listProviderStatuses } from "@/lib/providers/registry";
import { listCardProviderStatuses } from "@/lib/gateway/card/registry";

export type ReadinessStatus = "ok" | "warning" | "fail";

export interface ReadinessCheck {
  name: string;
  status: ReadinessStatus;
  message: string;
}

export interface ReadinessSnapshot {
  ready: boolean;
  service: "sawapay";
  environment: string;
  checks: ReadinessCheck[];
  backlog: {
    staleProviderMovements: number;
    staleWebhookEvents: number;
    staleNotificationDeliveries: number;
  };
  providerStates: Array<{ key: string; state: string }>;
  timestamp: string;
}

function configuredSecret(name: string) {
  const value = process.env[name]?.trim();
  return Boolean(value && value.length >= 32);
}

function looksPlaceholder(value: string) {
  const lower = value.toLowerCase();
  return lower.includes("replace-with") ||
    lower.includes("change-me") ||
    lower.includes("changeme") ||
    lower.includes("ci-only") ||
    lower.includes("example-secret");
}

export async function getReadinessSnapshot(): Promise<ReadinessSnapshot> {
  const env = getServerEnv();
  const production = env.SAWAPAY_ENVIRONMENT === "production";
  const checks: ReadinessCheck[] = [];

  try {
    await prisma.$queryRawUnsafe("SELECT 1");
    checks.push({ name: "database", status: "ok", message: "Database is reachable." });
  } catch {
    checks.push({ name: "database", status: "fail", message: "Database is unavailable." });
    return {
      ready: false,
      service: "sawapay",
      environment: env.SAWAPAY_ENVIRONMENT,
      checks,
      backlog: { staleProviderMovements: 0, staleWebhookEvents: 0, staleNotificationDeliveries: 0 },
      providerStates: [],
      timestamp: new Date().toISOString()
    };
  }

  const staleAt = new Date(Date.now() - 15 * 60_000);
  const [
    activeCurrencies,
    activePricingRules,
    revenue,
    activeWebhookEndpoints,
    pendingProviderMovements,
    staleProviderMovements,
    staleWebhookEvents,
    staleNotificationDeliveries,
    cardRoutes
  ] = await Promise.all([
    prisma.currency.count({ where: { isActive: true } }),
    prisma.pricingRule.count({ where: { isActive: true } }),
    prisma.user.findUnique({
      where: { email: "revenue@sawapay.internal" },
      select: { status: true, wallets: { select: { id: true }, take: 1 } }
    }),
    prisma.webhookEndpoint.count({ where: { isActive: true } }),
    prisma.providerMovement.count({ where: { status: { in: ["PENDING", "PROCESSING"] } } }),
    prisma.providerMovement.count({
      where: { status: { in: ["PENDING", "PROCESSING"] }, updatedAt: { lt: staleAt } }
    }),
    prisma.webhookEvent.count({
      where: { status: { in: ["PENDING", "RETRYING"] }, createdAt: { lt: staleAt } }
    }),
    prisma.notificationDelivery.count({
      where: { status: "PENDING", updatedAt: { lt: staleAt } }
    }),
    prisma.paymentRoute.findMany({
      where: {
        flow: "COLLECTION",
        isActive: true,
        providerConfig: {
          kind: "CARD",
          status: production ? "LIVE" : { in: ["SANDBOX", "LIVE"] }
        }
      },
      select: {
        id: true,
        providerConfig: { select: { key: true, status: true } }
      }
    })
  ]);

  if (activeCurrencies < 1 || activePricingRules < 1 || !revenue || revenue.status !== "ACTIVE" || revenue.wallets.length < 1) {
    checks.push({
      name: "financial_configuration",
      status: "fail",
      message: "Currencies, pricing rules, or the SawaPay revenue wallet are not fully initialized."
    });
  } else {
    checks.push({
      name: "financial_configuration",
      status: "ok",
      message: activeCurrencies + " active currencies and " + activePricingRules + " active pricing rules are available."
    });
  }

  if (production) {
    if (!env.APP_URL.startsWith("https://")) {
      checks.push({ name: "production_url", status: "fail", message: "Production APP_URL must use HTTPS." });
    } else {
      checks.push({ name: "production_url", status: "ok", message: "Production APP_URL uses HTTPS." });
    }

    const secretFailure =
      looksPlaceholder(env.AUTH_SECRET) ||
      looksPlaceholder(env.ENCRYPTION_KEY) ||
      env.AUTH_SECRET === env.ENCRYPTION_KEY ||
      !configuredSecret("OPS_AUDIT_SECRET") ||
      !configuredSecret("OPS_SCHEDULER_SECRET");
    checks.push({
      name: "production_secrets",
      status: secretFailure ? "fail" : "ok",
      message: secretFailure
        ? "Production secrets are incomplete, placeholder-like, reused, or missing an operations audit/scheduler secret."
        : "Core production secrets passed structural checks."
    });

    const storageConfigured = Boolean(
      process.env.SUPABASE_URL &&
      process.env.SUPABASE_SERVICE_ROLE_KEY &&
      process.env.SUPABASE_KYC_BUCKET
    );
    checks.push({
      name: "compliance_storage",
      status: storageConfigured ? "ok" : "fail",
      message: storageConfigured
        ? "Private compliance document storage is configured."
        : "Production KYC/KYB document storage is not configured."
    });
  } else {
    checks.push({ name: "production_url", status: "ok", message: "HTTPS production URL check is not required outside production." });
    checks.push({ name: "production_secrets", status: "ok", message: "Strict production secret checks are not required in this environment." });
    checks.push({ name: "compliance_storage", status: "warning", message: "Compliance storage is optional outside production." });
  }

  let workerFailure = false;
  const emailConfigured = Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
  if (production && emailConfigured && !configuredSecret("NOTIFICATION_DELIVERY_SECRET")) workerFailure = true;
  if (production && activeWebhookEndpoints > 0 && !configuredSecret("WEBHOOK_DELIVERY_SECRET")) workerFailure = true;
  if (production && pendingProviderMovements > 0 && !configuredSecret("PROVIDER_SYNC_SECRET")) workerFailure = true;
  checks.push({
    name: "worker_configuration",
    status: workerFailure ? "fail" : "ok",
    message: workerFailure
      ? "One or more active asynchronous flows do not have a valid worker credential."
      : "Active asynchronous flows have sufficient worker configuration for this environment."
  });

  if (production && staleProviderMovements > 0) {
    checks.push({
      name: "provider_backlog",
      status: "fail",
      message: staleProviderMovements + " provider movement(s) have been pending for more than 15 minutes."
    });
  } else {
    checks.push({
      name: "provider_backlog",
      status: staleProviderMovements > 0 ? "warning" : "ok",
      message: staleProviderMovements + " stale provider movement(s)."
    });
  }

  const deliveryBacklog = staleWebhookEvents + staleNotificationDeliveries;
  checks.push({
    name: "delivery_backlog",
    status: deliveryBacklog > 0 ? "warning" : "ok",
    message: staleWebhookEvents + " stale webhook event(s), " +
      staleNotificationDeliveries + " stale notification delivery/deliveries."
  });

  const moneyProviders = listProviderStatuses();
  const cardProviders = listCardProviderStatuses();
  const providers = [...moneyProviders, ...cardProviders].map((provider) => ({
    key: provider.key,
    state: provider.state
  }));
  if (moneyProviders.every((provider) => provider.state === "NOT_CONFIGURED")) {
    checks.push({
      name: "external_money_rails",
      status: "warning",
      message: "No external money movement provider is configured; internal SawaPay wallet payments can still operate."
    });
  } else {
    checks.push({
      name: "external_money_rails",
      status: "ok",
      message: "At least one external money movement provider is configured."
    });
  }

  const cardState = new Map(cardProviders.map((provider) => [provider.key, provider.state]));
  const unusableCardRoutes = cardRoutes.filter((route) => {
    const state = cardState.get(route.providerConfig.key) ?? "NOT_CONFIGURED";
    return production ? state !== "LIVE" : state === "NOT_CONFIGURED";
  });
  if (unusableCardRoutes.length > 0) {
    checks.push({
      name: "card_acquiring",
      status: production ? "fail" : "warning",
      message: unusableCardRoutes.length + " enabled card route(s) do not have a matching runtime acquiring adapter."
    });
  } else if (cardRoutes.length === 0) {
    checks.push({
      name: "card_acquiring",
      status: "warning",
      message: "The card gateway is available in the application but no card-acquiring route is activated."
    });
  } else {
    checks.push({
      name: "card_acquiring",
      status: "ok",
      message: cardRoutes.length + " card-acquiring route(s) have matching runtime adapters."
    });
  }

  return {
    ready: !checks.some((check) => check.status === "fail"),
    service: "sawapay",
    environment: env.SAWAPAY_ENVIRONMENT,
    checks,
    backlog: { staleProviderMovements, staleWebhookEvents, staleNotificationDeliveries },
    providerStates: providers,
    timestamp: new Date().toISOString()
  };
}

export function publicReadiness(snapshot: ReadinessSnapshot) {
  return {
    ready: snapshot.ready,
    service: snapshot.service,
    environment: snapshot.environment,
    checks: snapshot.checks.map((check) => ({ name: check.name, status: check.status })),
    timestamp: snapshot.timestamp
  };
}
