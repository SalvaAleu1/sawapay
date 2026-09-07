# SawaPay Phases 25–27 — Production Readiness

## Phase 25 — Readiness and launch gating
SawaPay now separates liveness from readiness. `/api/health` remains a database liveness probe; `/api/readiness` checks financial initialization, production HTTPS/secrets, compliance storage, asynchronous worker configuration and stale backlogs without exposing secrets. `npm run ops:readiness` gives operators the detailed result and exits non-zero on a launch-critical failure.

## Phase 26 — Abuse and rate-limit protection
A Postgres-backed `RateLimitBucket` protects registration, login, MFA, password-reset requests and developer API usage. Request identities are HMACed with `AUTH_SECRET` before persistence. The existing account-level login/PIN lockouts remain in place, so this adds network/application abuse control rather than replacing user security controls.

## Phase 27 — Financial integrity and recovery
An integrity auditor checks negative wallet buckets, invalid transaction principal, posted-journal balance/completeness, refund ceilings and stale financial operations. It is available through a CLI and a protected internal scheduler endpoint. Database backup/restore scripts use PostgreSQL custom archives, validate archives before use, require explicit restore confirmations, and are paired with a recovery runbook.

These controls reduce operational risk but do not make SawaPay licensed, audited or approved by a bank/payment network. Regulatory authorization and live-provider onboarding remain external launch gates.
