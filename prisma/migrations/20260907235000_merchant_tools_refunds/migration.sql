ALTER TYPE "TransactionType" ADD VALUE IF NOT EXISTS 'REFUND';
ALTER TYPE "PricingOperation" ADD VALUE IF NOT EXISTS 'REFUND';

CREATE TABLE "PaymentLinkPayment" (
  "id" TEXT NOT NULL,
  "paymentLinkId" TEXT NOT NULL,
  "transactionId" TEXT NOT NULL,
  "payerUserId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PaymentLinkPayment_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PaymentLinkPayment_transactionId_key" ON "PaymentLinkPayment"("transactionId");
CREATE INDEX "PaymentLinkPayment_paymentLinkId_createdAt_idx" ON "PaymentLinkPayment"("paymentLinkId","createdAt");
CREATE INDEX "PaymentLinkPayment_payerUserId_createdAt_idx" ON "PaymentLinkPayment"("payerUserId","createdAt");
ALTER TABLE "PaymentLinkPayment" ADD CONSTRAINT "PaymentLinkPayment_paymentLinkId_fkey" FOREIGN KEY ("paymentLinkId") REFERENCES "PaymentLink"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PaymentLinkPayment" ADD CONSTRAINT "PaymentLinkPayment_transactionId_fkey" FOREIGN KEY ("transactionId") REFERENCES "Transaction"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "Refund" (
  "id" TEXT NOT NULL,
  "refundTransactionId" TEXT NOT NULL,
  "originalTransactionId" TEXT NOT NULL,
  "businessAccountId" TEXT NOT NULL,
  "payerUserId" TEXT NOT NULL,
  "amount" DECIMAL(24,8) NOT NULL,
  "reason" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Refund_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Refund_amount_positive" CHECK ("amount" > 0)
);
CREATE UNIQUE INDEX "Refund_refundTransactionId_key" ON "Refund"("refundTransactionId");
CREATE INDEX "Refund_originalTransactionId_createdAt_idx" ON "Refund"("originalTransactionId","createdAt");
CREATE INDEX "Refund_businessAccountId_createdAt_idx" ON "Refund"("businessAccountId","createdAt");
CREATE INDEX "Refund_payerUserId_createdAt_idx" ON "Refund"("payerUserId","createdAt");
ALTER TABLE "Refund" ADD CONSTRAINT "Refund_refundTransactionId_fkey" FOREIGN KEY ("refundTransactionId") REFERENCES "Transaction"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Refund" ADD CONSTRAINT "Refund_originalTransactionId_fkey" FOREIGN KEY ("originalTransactionId") REFERENCES "Transaction"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Refund" ADD CONSTRAINT "Refund_businessAccountId_fkey" FOREIGN KEY ("businessAccountId") REFERENCES "BusinessAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
