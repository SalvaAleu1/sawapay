-- Phases 7-9: multi-currency wallet buckets and database-level financial invariants.

ALTER TABLE "WalletBalance"
  ADD COLUMN "pendingBalance" DECIMAL(24,8) NOT NULL DEFAULT 0,
  ADD COLUMN "reservedBalance" DECIMAL(24,8) NOT NULL DEFAULT 0;

ALTER TABLE "Transaction"
  ADD COLUMN "usdEquivalentAmount" DECIMAL(24,8);

ALTER TABLE "WalletBalance"
  ADD CONSTRAINT "WalletBalance_available_nonnegative" CHECK ("balance" >= 0),
  ADD CONSTRAINT "WalletBalance_pending_nonnegative" CHECK ("pendingBalance" >= 0),
  ADD CONSTRAINT "WalletBalance_reserved_nonnegative" CHECK ("reservedBalance" >= 0);

ALTER TABLE "JournalLine"
  ADD CONSTRAINT "JournalLine_amount_positive" CHECK ("amount" > 0);


-- Backfill the new accounting ledger from any pre-existing wallet balances.
-- This migration runs once. Future movements are journaled by application code.
INSERT INTO "LedgerAccount" (
  "id", "accountCode", "ownerType", "ownerId", "category",
  "purpose", "currencyCode", "isActive", "createdAt", "updatedAt"
)
SELECT
  'phase8_user_' || md5(w."userId" || ':' || wb."currencyCode"),
  'USER:' || w."userId" || ':WALLET:' || wb."currencyCode",
  'USER'::"LedgerAccountOwnerType",
  w."userId",
  'LIABILITY'::"LedgerAccountCategory",
  'CUSTOMER_WALLET',
  wb."currencyCode",
  true,
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
FROM "WalletBalance" wb
JOIN "Wallet" w ON w."id" = wb."walletId"
JOIN "User" u ON u."id" = w."userId"
WHERE wb."balance" > 0
  AND u."email" <> 'revenue@sawapay.internal'
ON CONFLICT ("accountCode") DO NOTHING;

INSERT INTO "LedgerAccount" (
  "id", "accountCode", "ownerType", "ownerId", "category",
  "purpose", "currencyCode", "isActive", "createdAt", "updatedAt"
)
SELECT DISTINCT
  'phase8_revenue_' || md5(wb."currencyCode"),
  'SYS:REVENUE:' || wb."currencyCode",
  'SYSTEM'::"LedgerAccountOwnerType",
  NULL,
  'REVENUE'::"LedgerAccountCategory",
  'TRANSACTION_FEE_REVENUE',
  wb."currencyCode",
  true,
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
FROM "WalletBalance" wb
JOIN "Wallet" w ON w."id" = wb."walletId"
JOIN "User" u ON u."id" = w."userId"
WHERE wb."balance" > 0
  AND u."email" = 'revenue@sawapay.internal'
ON CONFLICT ("accountCode") DO NOTHING;

INSERT INTO "LedgerAccount" (
  "id", "accountCode", "ownerType", "ownerId", "category",
  "purpose", "currencyCode", "isActive", "createdAt", "updatedAt"
)
SELECT DISTINCT
  'phase8_opening_' || md5(wb."currencyCode"),
  'SYS:OPENING_CLEARING:' || wb."currencyCode",
  'SYSTEM'::"LedgerAccountOwnerType",
  NULL,
  'ASSET'::"LedgerAccountCategory",
  'OPENING_BALANCE_CLEARING',
  wb."currencyCode",
  true,
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
FROM "WalletBalance" wb
WHERE wb."balance" > 0
ON CONFLICT ("accountCode") DO NOTHING;

INSERT INTO "JournalEntry" (
  "id", "reference", "transactionId", "status", "description",
  "metadata", "postedAt", "createdAt"
)
SELECT
  'phase8_journal_' || md5(wb."id"),
  'SPJ-MIGRATION-' || upper(md5(wb."id")),
  NULL,
  'POSTED'::"JournalStatus",
  'Phase 8 opening balance migration',
  jsonb_build_object('walletBalanceId', wb."id"),
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
FROM "WalletBalance" wb
WHERE wb."balance" > 0;

INSERT INTO "JournalLine" (
  "id", "journalEntryId", "ledgerAccountId", "direction", "amount", "createdAt"
)
SELECT
  'phase8_debit_' || md5(wb."id"),
  'phase8_journal_' || md5(wb."id"),
  opening_account."id",
  'DEBIT'::"LedgerDirection",
  wb."balance",
  CURRENT_TIMESTAMP
FROM "WalletBalance" wb
JOIN "LedgerAccount" opening_account
  ON opening_account."accountCode" = 'SYS:OPENING_CLEARING:' || wb."currencyCode"
WHERE wb."balance" > 0;

INSERT INTO "JournalLine" (
  "id", "journalEntryId", "ledgerAccountId", "direction", "amount", "createdAt"
)
SELECT
  'phase8_credit_' || md5(wb."id"),
  'phase8_journal_' || md5(wb."id"),
  destination_account."id",
  'CREDIT'::"LedgerDirection",
  wb."balance",
  CURRENT_TIMESTAMP
FROM "WalletBalance" wb
JOIN "Wallet" w ON w."id" = wb."walletId"
JOIN "User" u ON u."id" = w."userId"
JOIN "LedgerAccount" destination_account
  ON destination_account."accountCode" =
    CASE
      WHEN u."email" = 'revenue@sawapay.internal'
        THEN 'SYS:REVENUE:' || wb."currencyCode"
      ELSE 'USER:' || w."userId" || ':WALLET:' || wb."currencyCode"
    END
WHERE wb."balance" > 0;

CREATE OR REPLACE FUNCTION "sawapay_validate_posted_journal"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW."status" = 'POSTED' THEN
    IF (SELECT COUNT(*) FROM "JournalLine" WHERE "journalEntryId" = NEW."id") < 2 THEN
      RAISE EXCEPTION 'Posted journal % must contain at least two lines', NEW."id";
    END IF;

    IF EXISTS (
      SELECT la."currencyCode"
      FROM "JournalLine" jl
      JOIN "LedgerAccount" la ON la."id" = jl."ledgerAccountId"
      WHERE jl."journalEntryId" = NEW."id"
      GROUP BY la."currencyCode"
      HAVING SUM(
        CASE
          WHEN jl."direction" = 'DEBIT' THEN jl."amount"
          ELSE -jl."amount"
        END
      ) <> 0
    ) THEN
      RAISE EXCEPTION 'Posted journal % is not balanced by currency', NEW."id";
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE CONSTRAINT TRIGGER "JournalEntry_balanced_when_posted"
AFTER INSERT OR UPDATE OF "status" ON "JournalEntry"
DEFERRABLE INITIALLY IMMEDIATE
FOR EACH ROW
EXECUTE FUNCTION "sawapay_validate_posted_journal"();

CREATE OR REPLACE FUNCTION "sawapay_protect_posted_journal_line"()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  parent_status "JournalStatus";
  parent_id TEXT;
BEGIN
  IF TG_OP = 'DELETE' THEN
    parent_id := OLD."journalEntryId";
  ELSE
    parent_id := NEW."journalEntryId";
  END IF;

  SELECT "status" INTO parent_status
  FROM "JournalEntry"
  WHERE "id" = parent_id;

  IF parent_status = 'POSTED' THEN
    RAISE EXCEPTION 'Journal lines for posted journal % are immutable', parent_id;
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "JournalLine_protect_posted"
BEFORE UPDATE OR DELETE ON "JournalLine"
FOR EACH ROW
EXECUTE FUNCTION "sawapay_protect_posted_journal_line"();
