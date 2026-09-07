# SawaPay architecture baseline — Phases 1–3

The existing repository remains the authoritative SawaPay codebase. SawaPay is being evolved as a modular monolith on Next.js and PostgreSQL/Prisma; domain services will only be split into separate deployments when scale, regulation, or operational isolation requires it.

## Phase 1 audit findings

The repository already includes personal/business flows, KYC/KYB, admin, developer APIs, wallet operations, provider abstractions, payment links, QR, Prisma and CI. The foundation gaps were:

- no single validated server environment boundary;
- no shared money/error primitives;
- CI did not prove migrations apply to a real PostgreSQL instance;
- the wallet ledger lacked a formal chart-of-accounts journal layer for assets, liabilities, provider clearing, revenue and expenses;
- DIRECT_URL was required by Prisma but missing from the environment template.

## Architecture boundaries

- `src/app`: delivery layer — UI, route handlers and server actions.
- `src/lib/core`: provider-agnostic primitives and invariants.
- `src/lib/config`: runtime configuration boundary.
- `src/lib/providers`: external provider adapters.
- `src/lib`: domain implementation, progressively moved behind explicit domain interfaces.
- `prisma`: source-of-truth schema and append-only migrations.

## Financial invariants

1. Money uses Decimal, never binary floating point.
2. Currency precision is defined centrally.
3. Every future posted journal must balance debits and credits per currency.
4. Posted journal lines are append-only.
5. Client-submitted balances or fees are never authoritative.
6. Provider webhooks are operational evidence, not settlement truth.
7. Retriable mutations must be idempotent.
8. Secrets, transaction PINs and raw card data must never be logged.
9. Every migration must apply to a clean PostgreSQL database before merge.
10. Providers integrate through adapters rather than leaking vendor logic into core domains.

## Phase 3 journal foundation

The existing `LedgerEntry` model remains temporarily so current wallet functionality is not broken. The new `LedgerAccount`, `JournalEntry` and `JournalLine` models establish the chart-of-accounts foundation required for assets, liabilities, clearing, provider balances, SawaPay revenue and expenses.

Phase 8 will move wallet posting atomically onto this journal engine after parity tests.

## Merge gate

CI now requires:

1. install from lockfile;
2. Prisma schema validation;
3. all migrations applied to PostgreSQL 16;
4. strict TypeScript check;
5. successful Next.js production build.
