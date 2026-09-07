-- Phases 19-21: executable FX records and notification delivery outbox.
CREATE TYPE "NotificationDeliveryStatus" AS ENUM ('PENDING','DELIVERED','FAILED','SKIPPED');
CREATE TABLE "ExchangeExecution" (
  "id" TEXT NOT NULL,
  "transactionId" TEXT NOT NULL,
  "sourceCurrencyCode" TEXT NOT NULL,
  "destinationCurrencyCode" TEXT NOT NULL,
  "sourceAmount" DECIMAL(24,8) NOT NULL,
  "destinationAmount" DECIMAL(24,8) NOT NULL,
  "rateUsed" DECIMAL(24,8) NOT NULL,
  "rateSourceId" TEXT NOT NULL,
  "rateDirection" TEXT NOT NULL,
  "rateCapturedAt" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ExchangeExecution_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ExchangeExecution_source_positive" CHECK ("sourceAmount" > 0),
  CONSTRAINT "ExchangeExecution_destination_positive" CHECK ("destinationAmount" > 0),
  CONSTRAINT "ExchangeExecution_rate_positive" CHECK ("rateUsed" > 0)
);
CREATE UNIQUE INDEX "ExchangeExecution_transactionId_key" ON "ExchangeExecution"("transactionId");
CREATE INDEX "ExchangeExecution_sourceCurrencyCode_destinationCurrencyCode_createdAt_idx" ON "ExchangeExecution"("sourceCurrencyCode","destinationCurrencyCode","createdAt");
ALTER TABLE "ExchangeExecution" ADD CONSTRAINT "ExchangeExecution_transactionId_fkey" FOREIGN KEY ("transactionId") REFERENCES "Transaction"("id") ON DELETE CASCADE ON UPDATE CASCADE;
CREATE TABLE "NotificationDelivery" (
  "id" TEXT NOT NULL,
  "notificationId" TEXT NOT NULL,
  "channel" TEXT NOT NULL,
  "provider" TEXT NOT NULL,
  "destinationMasked" TEXT,
  "status" "NotificationDeliveryStatus" NOT NULL DEFAULT 'PENDING',
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "providerReference" TEXT,
  "lastError" TEXT,
  "nextAttemptAt" TIMESTAMP(3),
  "deliveredAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "NotificationDelivery_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "NotificationDelivery_attempts_nonnegative" CHECK ("attempts" >= 0)
);
CREATE INDEX "NotificationDelivery_status_nextAttemptAt_createdAt_idx" ON "NotificationDelivery"("status","nextAttemptAt","createdAt");
CREATE INDEX "NotificationDelivery_notificationId_idx" ON "NotificationDelivery"("notificationId");
ALTER TABLE "NotificationDelivery" ADD CONSTRAINT "NotificationDelivery_notificationId_fkey" FOREIGN KEY ("notificationId") REFERENCES "Notification"("id") ON DELETE CASCADE ON UPDATE CASCADE;
