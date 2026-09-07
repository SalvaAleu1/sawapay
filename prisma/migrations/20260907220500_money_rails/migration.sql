-- Phases 13-15: internal transfer records, mobile-money movement tracking,
-- bank funding instructions, settlement batches and reconciliation.

CREATE TYPE "TransferClassification" AS ENUM ('DOMESTIC','CROSS_BORDER');
CREATE TYPE "BankInstructionStatus" AS ENUM ('PENDING','MATCHED','SETTLED','EXPIRED','CANCELLED');
CREATE TYPE "SettlementBatchStatus" AS ENUM ('DRAFT','READY','SUBMITTED','SETTLED','FAILED','CANCELLED');
CREATE TYPE "SettlementItemStatus" AS ENUM ('PENDING','SUBMITTED','SETTLED','FAILED');
CREATE TYPE "ReconciliationStatus" AS ENUM ('UNMATCHED','MATCHED','EXCEPTION');
CREATE TYPE "ReconciliationSource" AS ENUM ('BANK','MOBILE_MONEY');

CREATE TABLE "InternalTransfer" (
  "id" TEXT NOT NULL,
  "transactionId" TEXT NOT NULL,
  "senderIdentifierSnapshot" TEXT NOT NULL,
  "recipientIdentifierSnapshot" TEXT NOT NULL,
  "classification" "TransferClassification" NOT NULL,
  "senderCountryCode" TEXT NOT NULL,
  "recipientCountryCode" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "InternalTransfer_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "InternalTransfer_transactionId_key" ON "InternalTransfer"("transactionId");
CREATE INDEX "InternalTransfer_classification_createdAt_idx" ON "InternalTransfer"("classification","createdAt");
CREATE INDEX "InternalTransfer_recipientIdentifierSnapshot_createdAt_idx" ON "InternalTransfer"("recipientIdentifierSnapshot","createdAt");

CREATE TABLE "ProviderMovement" (
  "id" TEXT NOT NULL,
  "transactionId" TEXT NOT NULL,
  "providerKey" TEXT NOT NULL,
  "flow" "PaymentFlow" NOT NULL,
  "requestReference" TEXT NOT NULL,
  "providerReference" TEXT,
  "status" "TransactionStatus" NOT NULL DEFAULT 'PENDING',
  "providerStatus" TEXT,
  "lastPolledAt" TIMESTAMP(3),
  "callbackReceivedAt" TIMESTAMP(3),
  "rawResponse" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ProviderMovement_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ProviderMovement_transactionId_key" ON "ProviderMovement"("transactionId");
CREATE UNIQUE INDEX "ProviderMovement_requestReference_key" ON "ProviderMovement"("requestReference");
CREATE INDEX "ProviderMovement_providerKey_providerReference_idx" ON "ProviderMovement"("providerKey","providerReference");
CREATE INDEX "ProviderMovement_status_updatedAt_idx" ON "ProviderMovement"("status","updatedAt");

CREATE TABLE "BankSettlementAccount" (
  "id" TEXT NOT NULL,
  "bankName" TEXT NOT NULL,
  "accountName" TEXT NOT NULL,
  "accountNumberEncrypted" TEXT NOT NULL,
  "accountNumberMasked" TEXT NOT NULL,
  "currencyCode" TEXT NOT NULL,
  "countryCode" TEXT NOT NULL,
  "bankCode" TEXT,
  "branchCode" TEXT,
  "swiftCode" TEXT,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "BankSettlementAccount_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "BankSettlementAccount_currencyCode_countryCode_isActive_idx"
  ON "BankSettlementAccount"("currencyCode","countryCode","isActive");

CREATE TABLE "BankFundingInstruction" (
  "id" TEXT NOT NULL,
  "transactionId" TEXT NOT NULL,
  "settlementAccountId" TEXT NOT NULL,
  "reference" TEXT NOT NULL,
  "expectedAmount" DECIMAL(24,8) NOT NULL,
  "currencyCode" TEXT NOT NULL,
  "status" "BankInstructionStatus" NOT NULL DEFAULT 'PENDING',
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "matchedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "BankFundingInstruction_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "BankFundingInstruction_amount_positive" CHECK ("expectedAmount" > 0)
);
CREATE UNIQUE INDEX "BankFundingInstruction_transactionId_key" ON "BankFundingInstruction"("transactionId");
CREATE UNIQUE INDEX "BankFundingInstruction_reference_key" ON "BankFundingInstruction"("reference");
CREATE INDEX "BankFundingInstruction_status_expiresAt_idx" ON "BankFundingInstruction"("status","expiresAt");

CREATE TABLE "BankPayoutInstruction" (
  "id" TEXT NOT NULL,
  "transactionId" TEXT NOT NULL,
  "beneficiaryName" TEXT NOT NULL,
  "accountNumberEncrypted" TEXT NOT NULL,
  "accountNumberMasked" TEXT NOT NULL,
  "bankName" TEXT NOT NULL,
  "bankCode" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "BankPayoutInstruction_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "BankPayoutInstruction_transactionId_key" ON "BankPayoutInstruction"("transactionId");
CREATE INDEX "BankPayoutInstruction_bankName_createdAt_idx" ON "BankPayoutInstruction"("bankName","createdAt");

CREATE TABLE "SettlementBatch" (
  "id" TEXT NOT NULL,
  "reference" TEXT NOT NULL,
  "currencyCode" TEXT NOT NULL,
  "bankSettlementAccountId" TEXT NOT NULL,
  "status" "SettlementBatchStatus" NOT NULL DEFAULT 'DRAFT',
  "totalAmount" DECIMAL(24,8) NOT NULL DEFAULT 0,
  "itemCount" INTEGER NOT NULL DEFAULT 0,
  "createdByAdminId" TEXT,
  "submittedAt" TIMESTAMP(3),
  "settledAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "SettlementBatch_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "SettlementBatch_amount_nonnegative" CHECK ("totalAmount" >= 0),
  CONSTRAINT "SettlementBatch_count_nonnegative" CHECK ("itemCount" >= 0)
);
CREATE UNIQUE INDEX "SettlementBatch_reference_key" ON "SettlementBatch"("reference");
CREATE INDEX "SettlementBatch_status_createdAt_idx" ON "SettlementBatch"("status","createdAt");
CREATE INDEX "SettlementBatch_currencyCode_createdAt_idx" ON "SettlementBatch"("currencyCode","createdAt");

CREATE TABLE "SettlementItem" (
  "id" TEXT NOT NULL,
  "batchId" TEXT NOT NULL,
  "transactionId" TEXT NOT NULL,
  "amount" DECIMAL(24,8) NOT NULL,
  "beneficiaryName" TEXT NOT NULL,
  "accountNumberEncrypted" TEXT NOT NULL,
  "accountNumberMasked" TEXT NOT NULL,
  "bankName" TEXT NOT NULL,
  "bankCode" TEXT,
  "status" "SettlementItemStatus" NOT NULL DEFAULT 'PENDING',
  "externalReference" TEXT,
  "failureReason" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "SettlementItem_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "SettlementItem_amount_positive" CHECK ("amount" > 0)
);
CREATE UNIQUE INDEX "SettlementItem_transactionId_key" ON "SettlementItem"("transactionId");
CREATE INDEX "SettlementItem_batchId_status_idx" ON "SettlementItem"("batchId","status");

CREATE TABLE "ReconciliationRecord" (
  "id" TEXT NOT NULL,
  "source" "ReconciliationSource" NOT NULL,
  "externalReference" TEXT NOT NULL,
  "transactionId" TEXT,
  "amount" DECIMAL(24,8) NOT NULL,
  "currencyCode" TEXT NOT NULL,
  "status" "ReconciliationStatus" NOT NULL DEFAULT 'UNMATCHED',
  "matchedAt" TIMESTAMP(3),
  "rawPayload" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ReconciliationRecord_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ReconciliationRecord_amount_positive" CHECK ("amount" > 0)
);
CREATE UNIQUE INDEX "ReconciliationRecord_source_externalReference_key"
  ON "ReconciliationRecord"("source","externalReference");
CREATE INDEX "ReconciliationRecord_status_createdAt_idx" ON "ReconciliationRecord"("status","createdAt");
CREATE INDEX "ReconciliationRecord_transactionId_idx" ON "ReconciliationRecord"("transactionId");

ALTER TABLE "InternalTransfer" ADD CONSTRAINT "InternalTransfer_transactionId_fkey"
  FOREIGN KEY ("transactionId") REFERENCES "Transaction"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ProviderMovement" ADD CONSTRAINT "ProviderMovement_transactionId_fkey"
  FOREIGN KEY ("transactionId") REFERENCES "Transaction"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "BankFundingInstruction" ADD CONSTRAINT "BankFundingInstruction_transactionId_fkey"
  FOREIGN KEY ("transactionId") REFERENCES "Transaction"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "BankFundingInstruction" ADD CONSTRAINT "BankFundingInstruction_settlementAccountId_fkey"
  FOREIGN KEY ("settlementAccountId") REFERENCES "BankSettlementAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "BankPayoutInstruction" ADD CONSTRAINT "BankPayoutInstruction_transactionId_fkey"
  FOREIGN KEY ("transactionId") REFERENCES "Transaction"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SettlementBatch" ADD CONSTRAINT "SettlementBatch_bankSettlementAccountId_fkey"
  FOREIGN KEY ("bankSettlementAccountId") REFERENCES "BankSettlementAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SettlementBatch" ADD CONSTRAINT "SettlementBatch_createdByAdminId_fkey"
  FOREIGN KEY ("createdByAdminId") REFERENCES "AdminUser"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "SettlementItem" ADD CONSTRAINT "SettlementItem_batchId_fkey"
  FOREIGN KEY ("batchId") REFERENCES "SettlementBatch"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SettlementItem" ADD CONSTRAINT "SettlementItem_transactionId_fkey"
  FOREIGN KEY ("transactionId") REFERENCES "Transaction"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ReconciliationRecord" ADD CONSTRAINT "ReconciliationRecord_transactionId_fkey"
  FOREIGN KEY ("transactionId") REFERENCES "Transaction"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Backfill immutable transfer snapshots for historical internal transfers where
-- both verified personal identities and country codes are available.
INSERT INTO "InternalTransfer" (
  "id","transactionId","senderIdentifierSnapshot","recipientIdentifierSnapshot",
  "classification","senderCountryCode","recipientCountryCode","createdAt"
)
SELECT
  'phase13_transfer_' || md5(t."id"),
  t."id",
  COALESCE(spa."accountNumber", sba."merchantCode"),
  rpa."accountNumber",
  CASE WHEN su."countryCode" = ru."countryCode"
    THEN 'DOMESTIC'::"TransferClassification"
    ELSE 'CROSS_BORDER'::"TransferClassification"
  END,
  su."countryCode",
  ru."countryCode",
  t."createdAt"
FROM "Transaction" t
JOIN "User" su ON su."id" = t."senderUserId"
JOIN "User" ru ON ru."id" = t."recipientUserId"
LEFT JOIN "PersonalAccount" spa ON spa."userId" = su."id"
LEFT JOIN "BusinessAccount" sba ON sba."userId" = su."id"
JOIN "PersonalAccount" rpa ON rpa."userId" = ru."id"
WHERE t."type" = 'TRANSFER'
  AND COALESCE(spa."accountNumber", sba."merchantCode") IS NOT NULL
  AND su."countryCode" IS NOT NULL
  AND ru."countryCode" IS NOT NULL
ON CONFLICT ("transactionId") DO NOTHING;
