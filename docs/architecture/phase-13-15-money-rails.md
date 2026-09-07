# SawaPay Phases 13–15 — Internal Transfers, Mobile Money, Bank Settlement

## Phase 13 — Internal Wallet Transfers

Internal wallet transfers now have a dedicated immutable record in addition to the generic transaction and journal.

Each completed transfer stores:
- the SawaPay sender identifier snapshot (`SP...` or `SPM...`);
- recipient `SP...` account snapshot;
- sender/recipient verified countries;
- server-derived domestic or cross-border classification.

The customer no longer declares whether a transfer is cross-border.

### Transfer review

The consumer send-money flow now separates review from authorization:

1. user enters recipient, amount and currency;
2. SawaPay resolves the verified recipient;
3. SawaPay derives domestic/cross-border classification;
4. SawaPay returns an estimated dynamic fee, estimated total debit and available balance;
5. only then does the user enter the transaction PIN and authorize.

The developer API exposes the same review through:
`POST /api/v1/transfers/quote`.

The final transaction recalculates pricing and risk at authorization time; the review quote cannot override server-side pricing.

## Phase 14 — Mobile Money Infrastructure

The MTN MoMo placeholder has been replaced with a real asynchronous adapter.

Implemented:
- collection and disbursement product subscription keys;
- OAuth token acquisition and token caching;
- RequestToPay;
- Disbursement Transfer;
- provider UUID references distinct from SawaPay public references;
- callback URL per provider transaction;
- collection status polling;
- payout status polling;
- provider movement persistence;
- callback-received timestamps;
- raw provider result capture;
- missed-callback polling endpoint.

### Callback security model

MTN callbacks are treated only as a wake-up signal.

SawaPay never credits or completes a transaction from callback JSON alone. The callback identifies the stored provider reference, then SawaPay calls MTN's authenticated status endpoint. Ledger state changes only from the server-to-server status result.

The internal polling endpoint:
`POST /api/internal/provider-sync`

requires:
`Authorization: Bearer <PROVIDER_SYNC_SECRET>`

and refreshes pending provider movements as a fallback when callbacks are missed.

### MTN environment

Required for collection:
- `MTN_MOMO_COLLECTION_SUBSCRIPTION_KEY` (or legacy fallback `MTN_MOMO_SUBSCRIPTION_KEY`);
- `MTN_MOMO_API_USER`;
- `MTN_MOMO_API_KEY`;
- `MTN_MOMO_TARGET_ENVIRONMENT`.

Disbursement uses `MTN_MOMO_DISBURSEMENT_SUBSCRIPTION_KEY`.

The callback domain is derived from `APP_URL` and must match the production onboarding/API-user domain requirements.

## Phase 15 — Bank Payments & Settlement

SawaPay does not invent a generic live-bank API.

Until a contracted bank/PSP integration exists, bank movement uses controlled bank instructions, batching and reconciliation.

### Bank funding

A bank deposit:

1. creates a PENDING SawaPay deposit;
2. increases pending wallet balance, not available balance;
3. selects an active SawaPay bank settlement account matching country/currency;
4. creates a unique `SPB-...` funding reference;
5. returns bank instructions to the user;
6. remains unspendable until reconciliation.

An administrator supplies the bank-statement reference, amount, currency and SawaPay funding reference.

Only an exact, unexpired match confirms the deposit and moves pending funds to available. Mismatches become reconciliation exceptions.

### Bank withdrawal

Bank payout account numbers are AES-256-GCM encrypted at rest.

Ordinary transaction/withdrawal records contain only masked values such as:
`****5544`.

Pending bank withdrawals are collected into a `SettlementBatch`.

A batch contains encrypted settlement items and can be exported by an authenticated admin as CSV. Plain account numbers exist only while the protected export is generated server-side.

After the payout file is submitted, each item remains SUBMITTED until a real bank payout reference is recorded.

Only then:
- the withdrawal becomes COMPLETED;
- the settlement item becomes SETTLED;
- a bank reconciliation record is created;
- the batch becomes SETTLED when every item is settled.

### Admin operations

`/admin/settlements` provides:
- bank settlement-account registration;
- bank deposit reconciliation;
- payout batch creation;
- batch submission state;
- masked payout-item review;
- payout settlement confirmation;
- reconciliation history.

Protected settlement export:
`GET /api/admin/settlements/:id/export`

## Data-security invariants

- full bank account numbers are encrypted;
- normal pages/logical records expose masked values only;
- no bank deposit becomes spendable before reconciliation;
- no bank withdrawal completes merely because it entered a batch;
- provider callbacks cannot directly mutate balances;
- provider and bank references are stored separately from SawaPay public transaction references.

## CI verification

The Phase 13–15 integration suite verifies:

1. verified recipient transfer preview;
2. immutable internal-transfer identity/classification snapshot;
3. encrypted SawaPay settlement account storage;
4. bank deposit pending balance before reconciliation;
5. exact bank reconciliation releasing funds;
6. encrypted bank payout instruction storage and masked withdrawal record;
7. settlement batch creation and protected plaintext reconstruction;
8. submitted settlement-item completion and reconciliation;
9. MTN OAuth request composition;
10. MTN RequestToPay asynchronous initiation;
11. MTN callback URL construction;
12. MTN collection status polling;
13. MTN payout initiation and status polling.

The suite runs in addition to all previous financial-core, pricing/risk/routing, migration, TypeScript and production-build gates.
