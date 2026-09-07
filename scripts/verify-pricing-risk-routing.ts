import assert from "node:assert/strict";
import { Decimal } from "@prisma/client/runtime/library";
import { prisma } from "../src/lib/db";
import { assessTransactionRisk } from "../src/lib/risk/engine";
import { calculatePricingQuote } from "../src/lib/pricing/engine";
import { LedgerError } from "../src/lib/financial/errors";
import { rankRouteCandidates, selectPaymentRoute } from "../src/lib/routing/router";

async function main() {
  await prisma.currency.upsert({
    where: { code: "USD" },
    update: { isActive: true },
    create: {
      code: "USD",
      name: "US Dollar",
      symbol: "$",
      decimals: 2,
      isActive: true,
      isSettlement: true
    }
  });

  const riskUser = await prisma.user.create({
    data: {
      email: "phase-10-12-risk@sawapay.test",
      fullName: "Pricing Risk Router Test",
      passwordHash: "ci-test-only",
      status: "ACTIVE",
      accountType: "BUSINESS",
      emailVerifiedAt: new Date(),
      countryCode: "SS"
    }
  });

  const review = await assessTransactionRisk({
    userId: riskUser.id,
    operation: "WITHDRAWAL",
    amount: "6000",
    currencyCode: "USD"
  });
  assert.equal(review.action, "REVIEW");
  assert.equal(review.score, 40);
  assert.equal(review.amountUsd.toString(), "6000");

  const persistedReview = await prisma.riskDecision.findUniqueOrThrow({
    where: { id: review.decisionId }
  });
  assert.equal(persistedReview.action, "REVIEW");

  const openCase = await prisma.complianceCase.findFirst({
    where: {
      userId: riskUser.id,
      caseType: "FRAUD",
      status: { in: ["OPEN", "UNDER_REVIEW"] }
    }
  });
  assert.ok(openCase);

  const blocked = await assessTransactionRisk({
    userId: riskUser.id,
    operation: "STANDARD_TRANSFER",
    amount: "100",
    currencyCode: "USD"
  });
  assert.equal(blocked.action, "BLOCK");
  assert.equal(blocked.score, 100);

  const quote = await prisma.$transaction(async (tx) =>
    calculatePricingQuote(tx, {
      operation: "STANDARD_TRANSFER",
      currencyCode: "USD",
      amount: "100",
      countryCode: "SS",
      riskScore: 0
    })
  );
  assert.equal(quote.feeAmount.toString(), "0.1");
  assert.equal(quote.effectiveFeeBps, 10);
  assert.equal(quote.chargeMode, "SENDER_ADDED");

  let guardrailConflict = false;
  try {
    await prisma.$transaction(async (tx) =>
      calculatePricingQuote(tx, {
        operation: "STANDARD_TRANSFER",
        currencyCode: "USD",
        amount: "100",
        countryCode: "SS",
        providerKey: "expensive_provider",
        route: {
          providerCostBps: 100,
          providerCostFlat: new Decimal(0)
        },
        riskScore: 0
      })
    );
  } catch (error) {
    guardrailConflict =
      error instanceof LedgerError && error.code === "PRICING_GUARDRAIL_CONFLICT";
  }
  assert.equal(guardrailConflict, true);

  const providerA = await prisma.paymentProviderConfig.create({
    data: {
      key: "ci_route_a",
      kind: "BANK",
      displayName: "CI Route A",
      status: "SANDBOX"
    }
  });
  const providerB = await prisma.paymentProviderConfig.create({
    data: {
      key: "ci_route_b",
      kind: "BANK",
      displayName: "CI Route B",
      status: "SANDBOX"
    }
  });

  await prisma.paymentRoute.createMany({
    data: [
      {
        providerConfigId: providerA.id,
        flow: "PAYOUT",
        currencyCode: "USD",
        countryCode: "SS",
        providerCostBps: 30,
        providerCostFlat: 0,
        priority: 10,
        successRateBps: 9900,
        averageLatencyMs: 500,
        health: "HEALTHY"
      },
      {
        providerConfigId: providerB.id,
        flow: "PAYOUT",
        currencyCode: "USD",
        countryCode: "SS",
        providerCostBps: 5,
        providerCostFlat: 0,
        priority: 10,
        successRateBps: 9950,
        averageLatencyMs: 100,
        health: "DEGRADED"
      }
    ]
  });

  const routeRows = await prisma.paymentRoute.findMany({
    where: { providerConfigId: { in: [providerA.id, providerB.id] } },
    include: { providerConfig: true }
  });
  const ranked = rankRouteCandidates(
    routeRows,
    {
      flow: "PAYOUT",
      currencyCode: "USD",
      amount: "100",
      countryCode: "SS"
    },
    () => true
  );
  assert.equal(ranked.length, 2);
  assert.equal(ranked[0]?.route.providerConfig.key, "ci_route_a");

  let unavailable = false;
  try {
    await selectPaymentRoute({
      flow: "PAYOUT",
      currencyCode: "USD",
      amount: "100",
      countryCode: "SS",
      preferredProviderKey: "ci_route_a"
    });
  } catch (error) {
    unavailable =
      error instanceof LedgerError && error.code === "PAYMENT_ROUTE_UNAVAILABLE";
  }
  assert.equal(unavailable, true);

  console.log("Pricing, risk and routing verification passed.");
}

main()
  .finally(async () => {
    await prisma.$disconnect();
  })
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
