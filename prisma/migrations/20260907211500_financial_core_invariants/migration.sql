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
DEFERRABLE INITIALLY DEFERRED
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
