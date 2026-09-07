# SawaPay Observability, Scheduler, Security and Load Readiness

## Phase 28: runtime observability and hardening
Every dynamic request now receives a server-generated `x-sawapay-request-id`. The middleware forwards that ID into the request and returns it to the caller, making application logs and client-reported failures correlatable without exposing credentials.

Runtime responses add baseline hardening headers: no MIME sniffing, clickjacking denial, referrer controls, restricted browser capabilities, same-origin opener policy and HSTS in production. Next.js no longer advertises `x-powered-by`.

Structured logs are JSON and automatically redact fields whose names indicate passwords, PINs, tokens, authorization headers, cookies, API keys, card PAN/CVV or secrets.

The Server Action body limit is 24 MB because KYC/KYB can contain multiple documents with a 10 MB per-file validation ceiling. This fixes the earlier mismatch where Next.js could reject valid compliance forms before SawaPay's own validation ran.

## Phase 29: scheduled operations cycle
`POST /api/internal/ops-cycle` runs:
1. pending provider status synchronization;
2. webhook delivery/retry;
3. email notification delivery/retry;
4. financial-integrity audit;
5. expired rate-limit cleanup.

It requires `Authorization: Bearer <OPS_SCHEDULER_SECRET>`.

A database lease prevents two deployments/schedulers from running the same operations cycle concurrently. Every cycle is persisted in `OpsJobRun` with status, duration and a non-secret JSON summary.

You can also run the same worker directly with:

```bash
npm run ops:cycle
```

### Scheduling after deployment
This repository intentionally does **not** pretend a hosting scheduler is already configured. Configure one scheduler in the actual deployment platform to call the operations endpoint regularly. A five-minute cadence is a sensible starting point for a small pilot; shorten only when provider/webhook delivery requirements justify the cost.

The scheduler must send `OPS_SCHEDULER_SECRET`, use HTTPS, and have alerting for repeated non-2xx responses. Do not configure multiple independent schedulers unless you intentionally rely on the database lease for failover.

## Phase 30: staging security and load evidence
Run against a staging deployment, never against production first:

```bash
SECURITY_TARGET_URL=https://staging.example npm run security:smoke
LOAD_TARGET_URL=https://staging.example npm run load:smoke
```

The security smoke test verifies the runtime headers, correlation ID, technology-header suppression, HSTS on HTTPS, public readiness response shape and rejection of unauthenticated operations calls.

The load smoke test uses only Node's built-in fetch. Defaults:
- 200 requests;
- concurrency 20;
- `/api/health`;
- p95 threshold 1500 ms;
- error-rate threshold 1%.

Tune with `LOAD_REQUESTS`, `LOAD_CONCURRENCY`, `LOAD_PATH`, `LOAD_MAX_P95_MS` and `LOAD_MAX_ERROR_RATE`.

A smoke load test is not a capacity certification. Before a public-money launch, run realistic transaction journeys in staging with production-like database pooling, provider sandboxes, queue traffic and reconciliation. Do not load-test live third-party payment APIs without their permission.

## Deployment evidence still required
Repository CI proves code/build correctness. It cannot prove:
- the production domain/DNS/TLS path;
- scheduler execution on the chosen host;
- real provider latency/failure behavior;
- a restored production-like backup;
- penetration-test findings;
- the load level the deployed database/network can sustain.

Collect those as deployment evidence before controlled pilot launch.
