# SawaPay Phases 16–18 — Merchant Checkout and Webhooks

## Phase 16 — Merchant Checkout Sessions

The developer API can now create real, persisted hosted checkout sessions with `POST /api/v1/checkout/sessions`.

Controls:
- authenticated API key with `payments:write` scope;
- developer must own an approved KYB business account with an allocated `SPM...` merchant code;
- active currency validation;
- positive server-validated amount;
- configurable expiry from 5 minutes to 24 hours;
- optional success and cancel URLs;
- application ownership is stored on the checkout session;
- the API returns the SawaPay hosted checkout URL.

A checkout session does not claim an external card payment happened. It is a payment intent/session until an actual supported rail completes.

## Phase 17 — Hosted SawaPay Checkout

`/checkout/[id]` is now a usable hosted payment surface.

The first live payment method is SawaPay Wallet. A signed-in customer authorizes the payment with the existing 4-digit transaction PIN. The merchant never receives the PIN.

The payment runs through the existing merchant-payment ledger, dynamic pricing, personal-account limits and risk controls. The checkout ID is used as an idempotency key so retries cannot intentionally create a new logical payment. On success the checkout session is linked to the immutable transaction and marked completed.

Card acceptance is deliberately not faked. A tokenized/hosted card-acquirer adapter will be connected when SawaPay has credentials from a provider that legally onboards the business. Raw PAN/CVV collection is not introduced into the SawaPay application.

## Phase 18 — Signed Merchant Webhook Delivery

Completed application checkouts now enqueue `checkout.completed` events for every active webhook endpoint belonging to the application.

Delivery security:
- HTTPS-only destination URLs;
- localhost and obvious local-network hostnames rejected;
- redirects disabled;
- 10-second request timeout;
- HMAC-SHA256 signatures over `<timestamp>.<raw-body>`;
- `x-sawapay-event-id`, `x-sawapay-timestamp`, and `x-sawapay-signature` headers;
- response bodies truncated before storage;
- every attempt persisted in `WebhookDelivery`;
- maximum six attempts;
- event states progress through PENDING, RETRYING, DELIVERED or FAILED.

The internal worker endpoint is `POST /api/internal/webhook-delivery` and requires `Authorization: Bearer <WEBHOOK_DELIVERY_SECRET>`.

## Result

SawaPay now has the merchant-side payment lifecycle needed before external card acquiring is connected: API-created payment session → hosted checkout → ledger-backed payment → application-scoped signed webhook event. This keeps the gateway honest: unsupported external rails remain unavailable rather than returning fake success.
