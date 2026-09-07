-- Phases 10-12: dynamic pricing, risk decisions and payment routing.

CREATE TYPE "PricingOperation" AS ENUM (
  'STANDARD_TRANSFER',
  'CROSS_BORDER_TRANSFER',
  'MERCHANT_PAYMENT',
  'DEPOSIT',
  'WITHDRAWAL',
  'CARD_PAYMENT',
  'PAYOUT'
);

CREATE TYPE "PricingChargeMode" AS ENUM (
  'SENDER_ADDED',
  'RECIPIENT_DEDUCTED',
  'PLATFORM_ABSORBED'
);

CREATE TYPE "RiskAction" AS ENUM ('ALLOW', 'REVIEW', 'BLOCK');

CREATE TYPE "RiskMetric" AS ENUM (
  'SINGLE_AMOUNT_USD',
  'WINDOW_VOLUME_USD',
  'WINDOW_COUNT',
  'FAILED_PIN_ATTEMPTS',
  'OPEN_HIGH_RISK_CASES'
);

CREATE TYPE "PaymentFlow" AS ENUM ('COLLECTION', 'PAYOUT');

CREATE TYPE "RouteHealth" AS ENUM ('UNKNOWN', 'HEALTHY', 'DEGRADED', 'DOWN');

CREATE TABLE "PricingRule" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "operation" "PricingOperation" NOT NULL,
  "providerKey" TEXT,
  "currencyCode" TEXT,
  "countryCode" TEXT,
  "networkCostBps" INTEGER NOT NULL DEFAULT 0,
  "operationalCostBps" INTEGER NOT NULL DEFAULT 0,
  "operationalCostFlat" DECIMAL(24,8) NOT NULL DEFAULT 0,
  "riskBufferMaxBps" INTEGER NOT NULL DEFAULT 0,
  "marginBps" INTEGER NOT NULL DEFAULT 0,
  "minimumFee" DECIMAL(24,8),
  "maximumFee" DECIMAL(24,8),
  "minimumEffectiveBps" INTEGER NOT NULL DEFAULT 0,
  "maximumEffectiveBps" INTEGER NOT NULL,
  "chargeMode" "PricingChargeMode" NOT NULL,
  "priority" INTEGER NOT NULL DEFAULT 0,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "startsAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "endsAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PricingRule_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "PricingRule_bps_nonnegative" CHECK (
    "networkCostBps" >= 0 AND
    "operationalCostBps" >= 0 AND
    "riskBufferMaxBps" >= 0 AND
    "marginBps" >= 0 AND
    "minimumEffectiveBps" >= 0 AND
    "maximumEffectiveBps" >= "minimumEffectiveBps"
  ),
  CONSTRAINT "PricingRule_fees_nonnegative" CHECK (
    "operationalCostFlat" >= 0 AND
    ("minimumFee" IS NULL OR "minimumFee" >= 0) AND
    ("maximumFee" IS NULL OR "maximumFee" >= 0) AND
    ("minimumFee" IS NULL OR "maximumFee" IS NULL OR "maximumFee" >= "minimumFee")
  )
);

CREATE INDEX "PricingRule_operation_isActive_priority_idx"
  ON "PricingRule"("operation", "isActive", "priority");

CREATE INDEX "PricingRule_providerKey_currencyCode_countryCode_idx"
  ON "PricingRule"("providerKey", "currencyCode", "countryCode");

CREATE TABLE "PricingQuote" (
  "id" TEXT NOT NULL,
  "transactionId" TEXT,
  "pricingRuleId" TEXT NOT NULL,
  "operation" "PricingOperation" NOT NULL,
  "currencyCode" TEXT NOT NULL,
  "providerKey" TEXT,
  "amount" DECIMAL(24,8) NOT NULL,
  "providerCost" DECIMAL(24,8) NOT NULL,
  "networkCost" DECIMAL(24,8) NOT NULL,
  "operationalCost" DECIMAL(24,8) NOT NULL,
  "riskCost" DECIMAL(24,8) NOT NULL,
  "marginAmount" DECIMAL(24,8) NOT NULL,
  "feeAmount" DECIMAL(24,8) NOT NULL,
  "effectiveFeeBps" INTEGER NOT NULL,
  "riskScore" INTEGER NOT NULL DEFAULT 0,
  "chargeMode" "PricingChargeMode" NOT NULL,
  "breakdown" JSONB NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PricingQuote_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "PricingQuote_amount_positive" CHECK ("amount" > 0),
  CONSTRAINT "PricingQuote_costs_nonnegative" CHECK (
    "providerCost" >= 0 AND
    "networkCost" >= 0 AND
    "operationalCost" >= 0 AND
    "riskCost" >= 0 AND
    "marginAmount" >= 0 AND
    "feeAmount" >= 0 AND
    "effectiveFeeBps" >= 0
  )
);

CREATE UNIQUE INDEX "PricingQuote_transactionId_key" ON "PricingQuote"("transactionId");
CREATE INDEX "PricingQuote_operation_currencyCode_createdAt_idx"
  ON "PricingQuote"("operation", "currencyCode", "createdAt");
CREATE INDEX "PricingQuote_providerKey_createdAt_idx"
  ON "PricingQuote"("providerKey", "createdAt");

CREATE TABLE "RiskRule" (
  "id" TEXT NOT NULL,
  "key" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "metric" "RiskMetric" NOT NULL,
  "operation" "PricingOperation",
  "threshold" DECIMAL(24,8) NOT NULL,
  "windowSeconds" INTEGER,
  "action" "RiskAction" NOT NULL,
  "scoreImpact" INTEGER NOT NULL DEFAULT 0,
  "priority" INTEGER NOT NULL DEFAULT 0,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "RiskRule_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "RiskRule_threshold_nonnegative" CHECK ("threshold" >= 0),
  CONSTRAINT "RiskRule_score_range" CHECK ("scoreImpact" >= 0 AND "scoreImpact" <= 100),
  CONSTRAINT "RiskRule_window_positive" CHECK ("windowSeconds" IS NULL OR "windowSeconds" > 0)
);

CREATE UNIQUE INDEX "RiskRule_key_key" ON "RiskRule"("key");
CREATE INDEX "RiskRule_metric_isActive_priority_idx"
  ON "RiskRule"("metric", "isActive", "priority");
CREATE INDEX "RiskRule_operation_isActive_idx"
  ON "RiskRule"("operation", "isActive");

CREATE TABLE "RiskDecision" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "transactionId" TEXT,
  "operation" "PricingOperation" NOT NULL,
  "action" "RiskAction" NOT NULL,
  "score" INTEGER NOT NULL,
  "amountUsd" DECIMAL(24,8) NOT NULL,
  "reasons" JSONB NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RiskDecision_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "RiskDecision_score_range" CHECK ("score" >= 0 AND "score" <= 100),
  CONSTRAINT "RiskDecision_amount_nonnegative" CHECK ("amountUsd" >= 0)
);

CREATE INDEX "RiskDecision_userId_createdAt_idx"
  ON "RiskDecision"("userId", "createdAt");
CREATE INDEX "RiskDecision_transactionId_idx"
  ON "RiskDecision"("transactionId");
CREATE INDEX "RiskDecision_action_createdAt_idx"
  ON "RiskDecision"("action", "createdAt");

CREATE TABLE "PaymentRoute" (
  "id" TEXT NOT NULL,
  "providerConfigId" TEXT NOT NULL,
  "flow" "PaymentFlow" NOT NULL,
  "currencyCode" TEXT NOT NULL,
  "countryCode" TEXT,
  "minAmount" DECIMAL(24,8),
  "maxAmount" DECIMAL(24,8),
  "providerCostBps" INTEGER NOT NULL DEFAULT 0,
  "providerCostFlat" DECIMAL(24,8) NOT NULL DEFAULT 0,
  "priority" INTEGER NOT NULL DEFAULT 0,
  "successRateBps" INTEGER NOT NULL DEFAULT 10000,
  "averageLatencyMs" INTEGER,
  "health" "RouteHealth" NOT NULL DEFAULT 'UNKNOWN',
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "lastHealthAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PaymentRoute_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "PaymentRoute_amount_range" CHECK (
    ("minAmount" IS NULL OR "minAmount" >= 0) AND
    ("maxAmount" IS NULL OR "maxAmount" >= 0) AND
    ("minAmount" IS NULL OR "maxAmount" IS NULL OR "maxAmount" >= "minAmount")
  ),
  CONSTRAINT "PaymentRoute_costs_nonnegative" CHECK (
    "providerCostBps" >= 0 AND "providerCostFlat" >= 0
  ),
  CONSTRAINT "PaymentRoute_success_rate_range" CHECK (
    "successRateBps" >= 0 AND "successRateBps" <= 10000
  ),
  CONSTRAINT "PaymentRoute_latency_nonnegative" CHECK (
    "averageLatencyMs" IS NULL OR "averageLatencyMs" >= 0
  )
);

CREATE INDEX "PaymentRoute_flow_currencyCode_countryCode_isActive_idx"
  ON "PaymentRoute"("flow", "currencyCode", "countryCode", "isActive");
CREATE INDEX "PaymentRoute_providerConfigId_health_idx"
  ON "PaymentRoute"("providerConfigId", "health");

CREATE TABLE "RoutingDecision" (
  "id" TEXT NOT NULL,
  "transactionId" TEXT,
  "paymentRouteId" TEXT NOT NULL,
  "providerKey" TEXT NOT NULL,
  "flow" "PaymentFlow" NOT NULL,
  "score" INTEGER NOT NULL,
  "reason" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RoutingDecision_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "RoutingDecision_transactionId_idx"
  ON "RoutingDecision"("transactionId");
CREATE INDEX "RoutingDecision_providerKey_createdAt_idx"
  ON "RoutingDecision"("providerKey", "createdAt");

ALTER TABLE "PricingQuote"
  ADD CONSTRAINT "PricingQuote_transactionId_fkey"
  FOREIGN KEY ("transactionId") REFERENCES "Transaction"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "PricingQuote"
  ADD CONSTRAINT "PricingQuote_pricingRuleId_fkey"
  FOREIGN KEY ("pricingRuleId") REFERENCES "PricingRule"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "RiskDecision"
  ADD CONSTRAINT "RiskDecision_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "RiskDecision"
  ADD CONSTRAINT "RiskDecision_transactionId_fkey"
  FOREIGN KEY ("transactionId") REFERENCES "Transaction"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "PaymentRoute"
  ADD CONSTRAINT "PaymentRoute_providerConfigId_fkey"
  FOREIGN KEY ("providerConfigId") REFERENCES "PaymentProviderConfig"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "RoutingDecision"
  ADD CONSTRAINT "RoutingDecision_transactionId_fkey"
  FOREIGN KEY ("transactionId") REFERENCES "Transaction"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "RoutingDecision"
  ADD CONSTRAINT "RoutingDecision_paymentRouteId_fkey"
  FOREIGN KEY ("paymentRouteId") REFERENCES "PaymentRoute"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
