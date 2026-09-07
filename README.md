# SawaPay

SawaPay is a Next.js 14 + TypeScript + PostgreSQL/Prisma wallet and payments platform built first for South Sudan and designed for East African expansion.

The repository now contains the full 24-phase product build plus post-build production-safety controls. It is **not a claim of regulatory approval or a license to hold or move public money**.

## Implemented

- Personal and business accounts, email/password authentication, optional TOTP 2FA and a separate 4-digit transaction PIN.
- KYC/KYB workflows, private compliance document storage integration, admin review and post-approval identifiers: `SP100000...` personal account numbers and `SPM10000...` merchant codes.
- Multi-currency wallets for SSP, USD and East African currencies, admin-controlled exchange rates and atomic FX execution.
- Double-entry general ledger plus wallet projections, serializable transactions, row locking, immutable audit logs and idempotent money movement.
- USD-equivalent personal daily-limit enforcement.
- Dynamic pricing based on provider/network/operational cost, risk buffer, margin and configured market guardrails; fees are not hard-coded percentages.
- Risk rules, compliance cases and payment-route selection.
- Internal transfers, merchant payments, MTN MoMo collection/disbursement adapter, bank funding/payout instructions, settlement batching and reconciliation.
- Hosted checkout, developer API keys/scopes, signed webhooks and retry delivery.
- Resend email notification outbox/delivery worker.
- Payment links, internally generated merchant QR payments and partial/full merchant refunds.
- Production readiness probes, privacy-preserving database rate limiting, financial-integrity auditing and guarded backup/restore tooling.
- Request correlation IDs, structured redacted logs, runtime security headers, persisted operations-cycle runs and database-leased background worker orchestration.
- Staging security-smoke and concurrent load-smoke harnesses with explicit pass/fail thresholds.
- Supabase public-schema lockdown: all Prisma application tables have RLS enabled and anonymous/authenticated Data API privileges revoked; SawaPay uses direct Prisma/Postgres access for financial data.
- Automated CI covering migrations, the financial core, pricing/risk/routing, money rails, FX/notifications/compliance, merchant tools/refunds, production-safety checks, TypeScript and the production Next.js build.

Architecture history is documented in `docs/architecture/`.

## Intentionally not faked

SawaPay refuses to treat an unavailable external rail as successful.

- MTN MoMo code performs real HTTP integration when valid credentials are supplied, but live operation still requires provider onboarding, correct country/product access and tested production credentials.
- Bank rails require a real banking/settlement partner and approved API/operational process.
- Card acquiring and card issuing require legally onboarded external partners. SawaPay must not collect raw PAN/CVV unless a compliant architecture and acquiring relationship are established.
- SMS is not active until a supported provider adapter and credentials are selected.
- Any external identity-verification provider remains dependent on its own onboarding and credentials.

## Critical external launch gates

Before public money touches SawaPay:

1. Complete business registration and obtain legal/regulatory advice for the countries of operation.
2. Confirm required payment/e-money/remittance/merchant-acquiring permissions and safeguarding structure.
3. Complete KYC/AML/CFT, sanctions, privacy, consumer-protection, complaints and record-retention policies.
4. Onboard and contract the actual mobile-money, bank and/or card partners; do not substitute test credentials.
5. Provision production PostgreSQL, private compliance storage, encrypted backup storage and monitored worker/scheduler execution.
6. Run provider sandbox certification, reconciliation drills, backup/restore drills, load testing, penetration/security review and incident-response exercises.
7. Run `npm run ops:readiness` and `npm run ops:integrity`; do not launch while either fails.

## Local setup

```bash
cp .env.example .env
npm install
npm run db:migrate:dev
npm run db:seed
npm run dev
```

Minimum core variables are `DATABASE_URL`, `DIRECT_URL`, `APP_URL`, `AUTH_SECRET` and `ENCRYPTION_KEY`. Use strong independent secrets.

## Verification

```bash
npm run db:validate
npm run test:financial-core
npm run test:pricing-risk-routing
npm run test:money-rails
npm run test:fx-notifications-compliance
npm run test:merchant-tools-refunds
npm run test:production-readiness
npm run typecheck
npm run build
```

## Operations

- `GET /api/health` — liveness.
- `GET /api/readiness` — safe readiness status for a deployment platform.
- `npm run ops:readiness` — detailed launch/operations readiness.
- `npm run ops:integrity` — financial invariant audit.
- `npm run db:backup -- backups/manual.dump` — verified PostgreSQL custom-format backup.
- `npm run db:restore -- backups/manual.dump` — guarded restore; requires explicit environment confirmations.
- `npm run ops:cycle` — provider/webhook/notification/integrity worker cycle.
- `SECURITY_TARGET_URL=https://staging.example npm run security:smoke` — deployed security smoke checks.
- `LOAD_TARGET_URL=https://staging.example npm run load:smoke` — deployed load smoke test.

See `docs/runbooks/production-operations.md`.

## Current next priorities

The next work is external activation and evidence, not pretending more providers exist: production database/monitoring, tested backup restoration, live provider onboarding, regulatory/compliance review, security/load testing, and then controlled pilot launch.
