# SawaPay Production Operations Runbook

## Before first production traffic
1. Set `SAWAPAY_ENVIRONMENT=production`, a public HTTPS `APP_URL`, independent random `AUTH_SECRET` and `ENCRYPTION_KEY`, and a random `OPS_AUDIT_SECRET` of at least 32 characters.
2. Configure the private KYC/KYB storage bucket and any asynchronous worker credentials used by enabled features.
3. Run migrations and seed the required currencies, pricing rules, revenue wallet and administrator.
4. Run `npm run ops:readiness`. Do not open traffic while it reports a failed check.
5. Run `npm run ops:integrity`. Any critical finding blocks launch.
6. Take and verify a backup with `npm run db:backup`.
7. Separately complete legal, licensing, safeguarding, AML/CFT, privacy and provider onboarding. Code readiness is not regulatory authorization.

## Liveness and readiness
- `GET /api/health` is liveness: it only proves the application and database respond.
- `GET /api/readiness` is safe to expose to an orchestrator. It returns only check names/statuses and HTTP 503 when a launch-critical check fails.
- `npm run ops:readiness` prints the detailed operator view, including backlog counts and provider state.

Readiness intentionally does not pretend that an unconfigured external provider is live. Internal SawaPay wallet payments may be operational while external rails remain only sandboxed or unconfigured.

## Financial integrity
Run `npm run ops:integrity` at deployment and on a regular operations schedule. It detects:
- negative wallet buckets;
- zero/negative transaction principal;
- unbalanced or incomplete posted journals;
- aggregate refunds above original principal;
- stale processing transactions and provider movements.

The internal `POST /api/internal/integrity-audit` endpoint exposes the same audit for an authorized scheduler. Authenticate with `Authorization: Bearer <OPS_AUDIT_SECRET>`. Never expose that secret to the browser.

## Backup
`npm run db:backup -- backups/manual.dump` invokes `pg_dump` through `DIRECT_URL` in PostgreSQL custom format, then validates the archive with `pg_restore --list`. PostgreSQL client tools must be installed in the operator environment. Backups are ignored by Git and must be copied to encrypted, access-controlled storage with a retention policy.

A backup is not proven until a restore drill succeeds.

## Restore drill
Use a non-production database first:

```bash
ALLOW_DATABASE_RESTORE=YES npm run db:restore -- backups/manual.dump
npm run db:migrate
npm run ops:integrity
npm run ops:readiness
```

For production, stop or drain application traffic first and set both one-operation confirmations:

```bash
ALLOW_DATABASE_RESTORE=YES \
PRODUCTION_RESTORE_CONFIRMATION=RESTORE_SAWAPAY_PRODUCTION \
npm run db:restore -- backups/approved.dump
```

After restore: deploy the expected application version, run migrations, run integrity/readiness, reconcile provider and bank records, and only then reopen traffic.

## Rate limiting
Authentication actions use privacy-preserving Postgres rate-limit buckets:
- registration: 5 attempts/hour per request identity;
- login: 10 attempts/15 minutes per request identity + email, in addition to the existing per-account lockout;
- MFA: 10 attempts/15 minutes per challenge identity;
- password-reset request: 5 attempts/15 minutes per request identity + email;
- public developer API: configurable application-wide requests/minute, default 600.

Only HMAC hashes of request identities are stored in `RateLimitBucket`; raw IP/email combinations are not persisted there.
