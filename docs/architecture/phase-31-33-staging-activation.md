# SawaPay Phases 31–33 — Staging Activation

## Phase 31 — Deployment target resolution
The repository is already linked to Vercel project `sawapay`; no duplicate project should be created. Historical GitHub deployment checks identified the Vercel scope and a previously successful deployment. Current Vercel access is blocked by OAuth scope authorization and free-plan deployment quota, not by the application build.

## Phase 32 — Staging database activation
The existing SawaPay Supabase project was resumed and initialized from the verified Prisma migration chain. Migration history was reconciled so later `prisma migrate deploy` operations can continue from the repository state. A final migration locks all Prisma financial/application tables away from Supabase Data API roles using RLS and privilege revocation.

## Phase 33 — Live evidence gate
A manually triggered GitHub workflow runs the existing security and load smoke harnesses against `STAGING_URL`. It fails closed if no target is configured. Live evidence remains pending until the existing Vercel scope is re-authorized and its free deployment quota permits a READY preview deployment.
