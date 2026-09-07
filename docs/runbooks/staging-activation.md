# Staging activation status

## Confirmed resources
- GitHub repository: `SalvaAleu1/sawapay`
- Vercel project identity: `sawapay` in scope `aleuwol12-2610s-projects`
- Supabase project: `SawaPay` (`tssnqcfdftmdlppjodtv`, eu-west-1)

## Current Vercel blockers
The connected Vercel OAuth session is not authorized for the personal project scope and the free account has reached the daily API deployment limit. Do not create a duplicate Vercel project. Re-authenticate the Vercel connection to the scope, then use the existing `sawapay` project after the free quota resets.

## Staging database
The existing SawaPay Supabase project was resumed and rebuilt from the repository migrations. Prisma migration history is aligned with the applied schema.

The financial tables are intentionally not exposed through the Supabase Data API. RLS is enabled and `anon`/`authenticated` table and sequence privileges are revoked. Server-side Prisma/Postgres access remains the application data path.

## Required Vercel staging environment
Configure Preview environment variables only:
- `DATABASE_URL`: Supavisor transaction pooler connection for runtime.
- `DIRECT_URL`: direct/session connection suitable for Prisma migrations.
- `APP_URL`: staging deployment URL.
- `AUTH_SECRET`, `ENCRYPTION_KEY`: independent random values.
- `SAWAPAY_ENVIRONMENT=sandbox`
- `OPS_AUDIT_SECRET`, `OPS_SCHEDULER_SECRET`
- `SUPABASE_URL=https://tssnqcfdftmdlppjodtv.supabase.co`
- `SUPABASE_SERVICE_ROLE_KEY`: server-only service role credential.
- `SUPABASE_KYC_BUCKET=sawapay-compliance`

External provider credentials may remain absent in staging; SawaPay must report those rails as unconfigured rather than simulate success.

## Live evidence gate
Once the existing Vercel scope is accessible and a real preview URL is READY:
1. Add that URL as GitHub repository secret `STAGING_URL`.
2. Run the `SawaPay Staging Evidence` workflow.
3. Require both `security:smoke` and `load:smoke` to pass.
4. Configure one scheduler to call `POST /api/internal/ops-cycle` with the scheduler secret.
5. Verify an `OpsJobRun` row is recorded and `/api/readiness` remains healthy.
