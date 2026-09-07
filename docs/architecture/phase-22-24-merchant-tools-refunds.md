# SawaPay Phases 22–24 — Payment Links, Merchant QR, Refunds

## Phase 22 — Durable Payment Links
Payment links now have an immutable PaymentLinkPayment record for each successful transaction. Browser retries use a UUID payment attempt plus the existing transaction idempotency key, so resubmitting the same screen does not debit the payer twice. Merchants can set optional expiry, see successful-payment counts, and deactivate links. Payment receipts are added to the notification outbox.

## Phase 23 — Merchant QR Acceptance
Approved businesses now get an actual standards-compliant QR SVG generated inside SawaPay with no third-party QR service. The QR contains only the merchant payment URL. Scanning opens /m/{SPM code}, where the customer signs in, chooses amount/currency, and authorizes with the 4-digit transaction PIN. The route uses the same merchant ledger, pricing and risk controls as every other merchant payment. Login and MFA now preserve a safe internal return path so a customer returns to the scanned payment after authentication.

The encoder is fixed to QR Version 5, error correction level L, byte mode and mask 0. This supports SawaPay merchant URLs up to 106 UTF-8 bytes. CI checks the generated matrix against an independently validated fingerprint.

## Phase 24 — Merchant Refunds
Businesses can issue partial or full refunds from the transaction dashboard and from POST /api/v1/refunds. Refunds require business ownership of the original completed merchant payment, transaction PIN on the dashboard, Idempotency-Key through the developer API, REFUND risk assessment, a database row lock, prior-refund aggregation, merchant-wallet debit, original-payer credit, a balanced refund journal, immutable Refund records, notifications, and payment.refunded webhooks for hosted-checkout payments.

Current policy returns principal only. The original SawaPay transaction fee is not silently reversed. Any future fee-refund policy must be explicit.

## Verification
CI verifies payment-link replay idempotency, single payment-link record creation, wallet balances, partial and full refunds, over-refund rejection, refund journals, and the QR matrix fingerprint before TypeScript and the production Next.js build.
