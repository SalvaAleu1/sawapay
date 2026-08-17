# SawaPay

A digital wallet and payments platform for South Sudan, architected for East African
expansion. Next.js 14 (App Router) + TypeScript + PostgreSQL/Prisma.

This README is deliberately blunt about what's real and what still needs work — that's
more useful to you than a README that just says "production ready."

---

## 1. What's actually implemented

- **Real financial ledger.** Every balance is derived from an immutable, append-only
  `LedgerEntry` table, written inside serializable database transactions with row locks.
  The frontend never sets a balance.
- **Real fee engine.** 3.5% standard transfer, 4.5% cross-border, 2% merchant payment,
  3.5% withdrawal — computed server-side, never trusted from the client.
- **Real account number / merchant code generation.** Atomic counter in Postgres, so
  concurrent signups can't collide (`SP100001`, `SPM10001`, ...).
- **Real auth.** bcrypt password hashing, a separate 4-digit transaction PIN (bcrypt
  hashed, PIN-lockout after 5 failed attempts), DB-backed revocable sessions for users,
  JWT sessions for admins, role-based admin access.
- **Real KYC/KYB workflow.** Submission → admin review → approve/reject/request-more-info,
  with the user's account only activated on approval.
- **Real idempotency.** Every money-moving `/api/v1/*` endpoint honors an
  `Idempotency-Key` header and will not double-process a retried request.
- **Real audit log.** Every login, KYC decision, transfer, exchange-rate change, and
  admin action is written to an append-only `AuditLog` table.
- **A working developer platform.** Applications, sandbox/production API keys (shown once,
  stored as bcrypt hashes), webhook endpoint registration, and public REST endpoints that
  run through the exact same ledger/fee code as the web app.

## 2. What is intentionally NOT faked — and what that means for you

Per the spec this was built from, SawaPay must never simulate a successful payment from an
unconfigured provider. So:

- **MTN Mobile Money is a real integration *boundary*, not a working integration.**
  `src/lib/providers/mtnMomo.ts` implements the adapter interface and a verified-webhook
  receiver, but the actual `fetch()` calls to MTN's Collections/Disbursements API are
  stubbed out with a clear error until you have real sandbox/production credentials and
  have tested the request/response shape against MTN's docs. Search their current API
  reference when you're ready — API shapes drift over time.
- **No bank settlement provider is wired up.** `BANK_PROVIDER_*` env vars exist as a slot;
  there's no bank in South Sudan confirmed integrated here.
- **No card issuing.** Card pricing is shown on the pricing page as "Coming soon" — there is
  no card product until a real issuing partner exists.
- **KYC document upload isn't wired to storage yet.** The `KycDocument` model and
  `STORAGE_*` env vars exist, but the KYC form only collects text fields today. Wire up an
  S3-compatible bucket and extend `submitPersonalKycAction` to accept file uploads.
- **Notifications (email/SMS) aren't sent yet.** The `Notification` model exists; nothing
  currently calls an email/SMS provider. Wire up `SMTP_*` / `SMS_PROVIDER_*`.
- **USSD, agent/vendor dashboards, checkout hosted pages, and QR payment scanning** have
  database schema support (`Agent`, `CheckoutSession`, `PaymentLink`) but no UI/API surface
  built yet in this pass.
- **The daily $10,000 personal limit** sums raw debit amounts across currencies as an
  approximation — a real deployment should convert each debit to its USD-equivalent at the
  rate in effect at the time (see the `NOTE` comment in `src/lib/ledger.ts`).

None of this was hidden or glossed over in the code — every stub says exactly what's
missing and where to wire it in.

## 3. Before you can run this, you need

1. **A PostgreSQL database.** Neon, Supabase, Railway, RDS — anything reachable by
   connection string.
2. **Node.js 18.18+** and npm.
3. Ten minutes to fill in `.env`.

## 4. Local setup

```bash
cp .env.example .env
# edit .env — at minimum set DATABASE_URL, AUTH_SECRET, ENCRYPTION_KEY,
# SEED_ADMIN_EMAIL, SEED_ADMIN_PASSWORD

npm install
npm run db:migrate:dev      # creates all tables from prisma/schema.prisma
npm run db:seed             # seeds currencies, the SawaPay revenue account, and your first admin
npm run dev                 # http://localhost:3000
```

Generate strong secrets:

```bash
openssl rand -hex 32   # use for AUTH_SECRET
openssl rand -hex 32   # use for ENCRYPTION_KEY
```

Sign in as admin at `/admin/login` with the `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD`
you set. Register a normal user at `/register`, submit KYC at `/dashboard/kyc`, then
approve it from `/admin/kyc` — that's what unlocks the account number and the ability to
send/receive money.

## 5. Deploying to Vercel

1. Push this project to a Git repository (GitHub/GitLab/Bitbucket).
2. Import it in Vercel.
3. In **Project Settings → Environment Variables**, add everything from `.env.example`
   that applies to your setup (at minimum: `DATABASE_URL`, `APP_URL`, `AUTH_SECRET`,
   `ENCRYPTION_KEY`; add `SEED_ADMIN_EMAIL`/`SEED_ADMIN_PASSWORD` only for the one-time seed).
4. Vercel will run `npm install` (which runs `prisma generate` via `postinstall`) and
   `npm run build` automatically.
5. Run migrations against your production database once, from your machine or a one-off
   job: `DATABASE_URL="<prod url>" npm run db:migrate`.
6. Run the seed once the same way: `DATABASE_URL="<prod url>" npm run db:seed`.
7. Deploy.

Serverless note: Postgres connection limits can be an issue on serverless platforms under
load. If you hit "too many connections," put a connection pooler (e.g. PgBouncer, or your
provider's built-in pooler — Neon and Supabase both offer one) in front of `DATABASE_URL`.

## 6. Project structure

```
prisma/schema.prisma       Full data model — the financial source of truth
prisma/seed.ts             Currencies, system revenue account, first admin
src/lib/ledger.ts          Core money-movement engine (transfers, merchant payments)
src/lib/fees.ts            Server-authoritative fee calculation
src/lib/deposits.ts        Deposit flow (pending until provider confirms)
src/lib/withdrawals.ts     Withdrawal flow (with reversal on provider failure)
src/lib/providers/         Payment provider adapters (MTN MoMo) + registry
src/lib/apiAuth.ts         API-key authentication for /api/v1
src/lib/idempotency.ts     Idempotency-Key handling for the public API
src/app/                   Marketing site, dashboards, admin, developer platform, /api/v1
src/app/actions/           Server Actions used by the internal web app (auth, wallet, kyc, admin, developer)
src/middleware.ts          Route protection for /dashboard, /business/dashboard, /admin, /developers/dashboard
```

## 7. Recommended next steps, roughly in order

1. Get real MTN MoMo sandbox credentials and finish `src/lib/providers/mtnMomo.ts`.
2. Wire up object storage and extend the KYC form to accept ID/selfie uploads.
3. Wire up an email/SMS provider and start sending the notifications the schema already
   supports.
4. Build the USSD gateway integration against the same ledger functions in `src/lib/ledger.ts`.
5. Add automated tests around `src/lib/ledger.ts` before you handle real money — this file
   is the one place where a bug costs actual currency.
6. Get a real legal/compliance review before advertising this as a licensed financial
   service anywhere.

## 8. A note on scope

This is a solid, honest MVP+ of a large specification — not the entire 89-section spec
built out. It's meant to be the foundation you and a development team extend, not a
finished, audited fintech product. Treat `src/lib/ledger.ts`, `src/lib/fees.ts`, and the
auth/PIN code as the parts worth the most scrutiny before real money touches them.
