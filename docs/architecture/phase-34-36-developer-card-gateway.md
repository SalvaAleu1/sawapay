# SawaPay Phases 34–36 — Developer and Card Gateway Foundation

## Phase 34 — SawaPay as the merchant payment gateway

SawaPay now treats merchant acceptance as a first-class product rather than only an internal wallet feature.

The merchant integration remains SawaPay-owned:
- businesses create a SawaPay business account and complete KYB;
- developers create applications and scoped API keys;
- applications create hosted checkout sessions through `POST /api/v1/checkout/sessions`;
- SawaPay Wallet is the native payment rail;
- card acceptance is an additional rail under the same checkout and transaction lifecycle;
- signed application webhooks remain the merchant's source of asynchronous payment events;
- merchant applications do not integrate separately with each upstream card acquirer.

This preserves a stable SawaPay API even when the upstream card-acquiring provider changes.

## Phase 35 — Card-data and provider boundary

Card acceptance uses `HostedCardProvider`, a dedicated contract for tokenized or provider-hosted card checkout.

The SawaPay application does not accept raw PAN or CVV in its ordinary Next.js route handlers or Server Actions. A card provider implementation must create a hosted/tokenized payment session and return only an opaque provider reference and redirect URL to SawaPay.

The provider registry is fail-closed. If no legitimate provider is registered and configured, SawaPay reports card payment as unavailable. It never fabricates a successful card transaction.

The normalized provider webhook contract contains:
- a provider event ID;
- SawaPay checkout session ID;
- opaque provider reference;
- normalized payment state;
- amount and currency when supplied by the provider;
- optional masked card metadata such as brand and last four digits;
- failure reason where applicable.

No raw card credentials belong in SawaPay logs, database records, webhook payloads or application events.

## Phase 36 — Dynamic card route selection

Card acquiring reuses SawaPay's existing `PaymentProviderConfig` and `PaymentRoute` infrastructure.

A card route is eligible only when:
- its flow is `COLLECTION`;
- its provider kind is `CARD`;
- currency, country and amount constraints match;
- the route is active and not down;
- the runtime provider adapter is actually configured;
- production routes are explicitly `LIVE`;
- sandbox/development routes are `SANDBOX` or `LIVE`.

Eligible card routes are ranked using the same operational signals already used by SawaPay routing: priority, provider success rate, health, latency and configured provider cost.

`getCheckoutMethodAvailability` exposes card checkout only when both the database route and runtime provider are available. SawaPay Wallet remains available independently.

## Production activation requirement

These phases intentionally do not invent an upstream card acquirer. A production card button must remain unavailable until SawaPay has credentials and an acquiring/processing agreement from a provider that can legally onboard the business and currencies being served.

The next implementation block completes the money lifecycle behind this foundation: card payment intent persistence, external-acquirer ledger capture, provider webhook idempotency, merchant settlement, card refunds/voids and chargeback/reconciliation handling.
