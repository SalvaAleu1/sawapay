# SawaPay Phases 19–21 — FX, Notifications, Compliance Documents

## Phase 19 — Executable Multi-Currency Exchange
The exchange page now executes real wallet conversions. The server resolves only active admin-controlled rates, persists the source rate and direction, applies the personal daily USD limit, and posts a four-line journal balanced independently in both currencies through FX clearing accounts. Direct pairs use SawaPay's buy rate; inverse pairs use the reciprocal sell rate. No client-provided rate is accepted.

## Phase 20 — Durable User Notifications
In-app notifications now have a persistent delivery outbox. Email delivery uses the Resend REST API, stores a masked destination, retries failures up to five times, and marks delivery successful only after a provider 2xx response. Missing credentials become SKIPPED, never fake success. The worker endpoint is POST /api/internal/notification-delivery and requires NOTIFICATION_DELIVERY_SECRET.

## Phase 21 — Private KYC/KYB Documents
Personal KYC now requires an identity document and selfie/liveness image. KYB requires registration evidence and representative ID. Files are limited to PDF/JPEG/PNG and 10 MB, uploaded server-side to a private Supabase Storage bucket, and represented in the database only by private keys. Partial upload failures are cleaned up. Compliance admins open evidence through five-minute signed URLs.

Required new variables: RESEND_API_KEY, EMAIL_FROM, NOTIFICATION_DELIVERY_SECRET, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_KYC_BUCKET.
