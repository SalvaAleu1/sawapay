-- Phase 3: financial chart-of-accounts and journal foundation.

CREATE TYPE "LedgerAccountCategory" AS ENUM ('ASSET', 'LIABILITY', 'EQUITY', 'REVENUE', 'EXPENSE', 'CLEARING');
CREATE TYPE "LedgerAccountOwnerType" AS ENUM ('SYSTEM', 'USER', 'BUSINESS', 'PROVIDER');
CREATE TYPE "JournalStatus" AS ENUM ('PENDING', 'POSTED', 'REVERSED');

CREATE TABLE "LedgerAccount" (
    "id" TEXT NOT NULL,
    "accountCode" TEXT NOT NULL,
    "ownerType" "LedgerAccountOwnerType" NOT NULL,
    "ownerId" TEXT,
    "category" "LedgerAccountCategory" NOT NULL,
    "purpose" TEXT NOT NULL,
    "currencyCode" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "LedgerAccount_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "JournalEntry" (
    "id" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "transactionId" TEXT,
    "status" "JournalStatus" NOT NULL DEFAULT 'PENDING',
    "description" TEXT,
    "metadata" JSONB,
    "postedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "JournalEntry_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "JournalLine" (
    "id" TEXT NOT NULL,
    "journalEntryId" TEXT NOT NULL,
    "ledgerAccountId" TEXT NOT NULL,
    "direction" "LedgerDirection" NOT NULL,
    "amount" DECIMAL(24,8) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "JournalLine_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "LedgerAccount_accountCode_key" ON "LedgerAccount"("accountCode");
CREATE INDEX "LedgerAccount_ownerType_ownerId_idx" ON "LedgerAccount"("ownerType", "ownerId");
CREATE INDEX "LedgerAccount_category_currencyCode_idx" ON "LedgerAccount"("category", "currencyCode");
CREATE INDEX "LedgerAccount_currencyCode_isActive_idx" ON "LedgerAccount"("currencyCode", "isActive");

CREATE UNIQUE INDEX "JournalEntry_reference_key" ON "JournalEntry"("reference");
CREATE INDEX "JournalEntry_transactionId_idx" ON "JournalEntry"("transactionId");
CREATE INDEX "JournalEntry_status_createdAt_idx" ON "JournalEntry"("status", "createdAt");

CREATE INDEX "JournalLine_journalEntryId_idx" ON "JournalLine"("journalEntryId");
CREATE INDEX "JournalLine_ledgerAccountId_createdAt_idx" ON "JournalLine"("ledgerAccountId", "createdAt");

ALTER TABLE "LedgerAccount"
ADD CONSTRAINT "LedgerAccount_currencyCode_fkey"
FOREIGN KEY ("currencyCode") REFERENCES "Currency"("code")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "JournalEntry"
ADD CONSTRAINT "JournalEntry_transactionId_fkey"
FOREIGN KEY ("transactionId") REFERENCES "Transaction"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "JournalLine"
ADD CONSTRAINT "JournalLine_journalEntryId_fkey"
FOREIGN KEY ("journalEntryId") REFERENCES "JournalEntry"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "JournalLine"
ADD CONSTRAINT "JournalLine_ledgerAccountId_fkey"
FOREIGN KEY ("ledgerAccountId") REFERENCES "LedgerAccount"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;
