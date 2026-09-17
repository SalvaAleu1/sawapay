# SawaPay Phases 37–39 — Card Gateway Completion

## Phase 37 — Hosted Card Payment Lifecycle

SawaPay now has a complete provider-neutral lifecycle for card checkout without collecting raw card data.

Flow:
1. A merchant application creates the existing hosted checkout session.
2. SawaPay exposes card only when an eligible `CARD` collection route and a configured runtime card provider both exist.
3. Card initiation creates a real pending `Transaction`, `PricingQuote`, `RiskDecision`, `RoutingDecision` and `ProviderMovement` before redirecting the customer.
4. The customer enters PAN/CVV only on the acquiring provider's hosted/tokenized page.
5. SawaPay trusts payment completion only after the provider adapter verifies the provider webhook.
6. Duplicate completion callbacks are idempotent and cannot credit the merchant twice.

Provider responses are checked against the exact expected charge amount and currency. A successful provider callback that does not match the SawaPay checkout is not posted to merchant funds; it creates a critical compliance case for review.

The existing generic financial models remain the source of truth. No parallel card-only balance system is introduced.

## Phase 38 — Capture, Ledger Settlement and Merchant Events

A verified card capture posts through SawaPay's double-entry accounting core:

- debit: provider-specific card-acquirer clearing asset;
- credit: merchant wallet liability for the calculated net settlement;
- credit: SawaPay transaction-fee revenue when the pricing charge mode assigns a collected fee.

The amount charged to the card, merchant net settlement and fee treatment are derived from the persisted `PricingQuote` and its charge mode. The merchant wallet projection and accounting journal are updated atomically.

A completed card checkout then:
- marks the `Transaction`, `ProviderMovement` and `CheckoutSession` completed;
- emits the existing signed merchant webhook lifecycle with `paymentMethod: card`;
- includes only safe display metadata such as card brand and last four digits when supplied by the acquirer;
- notifies the merchant of the received payment.

Failed or cancelled provider callbacks never post merchant funds. A terminal failure releases the checkout for a new payment attempt.

## Phase 39 — Refunds, Voids, Disputes and Reconciliation

### Card refunds

Card refunds are routed back to the original acquiring provider instead of crediting a fictional SawaPay payer wallet.

Before the external refund request is sent, SawaPay reserves the merchant's refund amount. This prevents double-spending while the asynchronous provider operation is pending. The reserve is consumed only after a verified successful refund callback and is released only after a verified definitive failure.

If the upstream refund request has an ambiguous network outcome, SawaPay keeps the funds reserved and marks the operation for reconciliation instead of assuming failure.

### Pre-capture voids

The developer API exposes an idempotent card-payment void endpoint. A card payment can be voided only before capture and only when the active acquiring adapter supports voids. Completed payments must use the refund lifecycle.

### Disputes and chargebacks

Verified dispute webhooks create a SawaPay compliance case and reserve available merchant funds. A dispute resolved in the merchant's favor releases the reserve.

A lost dispute posts a chargeback transaction. Reserved merchant funds are debited first. If the merchant no longer has enough available funds, SawaPay records the unfunded portion as a merchant chargeback receivable and leaves the compliance case in `ACTION_REQUIRED`; wallet balances are never silently driven negative.

Unexpected dispute amounts or currencies are not auto-posted and remain in critical manual review.

### Reconciliation

A protected internal reconciliation endpoint accepts normalized card settlement records from an authorized reconciliation process. It compares provider references, movement type, settled status, amount and currency with SawaPay's transaction and pricing records and writes matched/exception audit evidence.

An integrity audit also detects inconsistent provider/transaction completion, missing journals and card merchant payments missing pricing quotes.

## Activation boundary

The card gateway application architecture is complete, but production card acceptance remains fail-closed until SawaPay has a legitimate acquiring/processing relationship and a provider adapter that implements `HostedCardProvider` with real credentials and verified webhook signatures.

No generic adapter simulates a card approval. No SawaPay page or API accepts raw PAN, CVV or magnetic-stripe data.
