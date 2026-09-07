# SawaPay Phases 7–9 — financial core

## Phase 7 — Account Identity System

Permanent SawaPay payment identifiers are server-generated and database-sequenced.

- Personal accounts start at `SP100000`.
- Business merchant codes start at `SPM10000`.
- Existing sequence values are never reset or reused.
- Identifiers are normalized to uppercase before lookup.
- Personal and merchant formats are validated separately.
- `resolvePaymentIdentity` is the canonical recipient/merchant resolver and returns only ACTIVE, verified identities.
- Transaction and journal references use cryptographically secure random references instead of `Math.random()`.

## Phase 8 — Double-Entry Ledger

`JournalEntry + JournalLine` are now SawaPay's accounting source of truth.

### Internal transfer

- Debit sender customer-wallet liability for principal + fee.
- Credit recipient customer-wallet liability for principal.
- Credit SawaPay fee revenue for fee.

### Merchant payment

- Debit payer customer-wallet liability for the amount paid.
- Credit merchant customer-wallet liability for net settlement.
- Credit SawaPay fee revenue for the fee.

### Confirmed deposit

- Debit deposit/settlement clearing asset.
- Credit customer-wallet liability.

### Withdrawal initiation

- Debit customer-wallet liability for principal + fee.
- Credit payout clearing for principal.
- Credit SawaPay fee revenue for fee.

A failed withdrawal creates a new reversing journal rather than mutating the posted journal.

### Database-enforced invariants

PostgreSQL now rejects:
- negative available, pending or reserved wallet buckets;
- journal lines with zero/negative amounts;
- posted journals with fewer than two lines;
- posted journals whose debit and credit totals differ in any currency;
- updates/deletes to lines belonging to a posted journal.

Existing wallet balances are backfilled once into balanced opening journals during migration so accounting continuity is preserved.

The old `LedgerEntry` remains an append-only balance movement projection for history and compatibility. It is not the general ledger.

## Phase 9 — Multi-Currency Wallet Engine

Every wallet/currency row has:
- available balance (`balance`);
- pending balance;
- reserved balance.

The engine provides row-locked operations for:
- available debits;
- available credits;
- inbound pending funds;
- pending settlement into available;
- available-to-reserved holds;
- reserved release.

All currency operations validate that the currency is supported and active before changing balances.

Deposits now enter `pendingBalance` when initiated and become available only after trusted confirmation.

Personal daily-limit accounting no longer adds raw values from different currencies. Each outgoing transaction stores a server-calculated USD equivalent. If SawaPay lacks an active USD conversion path for a non-USD personal transaction, the transaction fails closed rather than guessing.

## Financial verification

CI uses PostgreSQL 16 and executes a financial-core integration scenario that verifies:

1. first fresh personal identifier is `SP100000`;
2. first fresh merchant identifier is `SPM10000`;
3. payment-identity resolution;
4. pending deposit creation;
5. confirmed deposit pending-to-available settlement;
6. transfer balances and fee revenue;
7. balanced transfer journals;
8. available/reserved bucket movement;
9. PostgreSQL rejection of an intentionally unbalanced posted journal.

The normal Prisma validation, full migration deployment, strict TypeScript and Next.js production build remain required after the financial test.
