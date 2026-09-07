# SawaPay Phases 10–12 — pricing, risk and payment orchestration

## Phase 10 — Dynamic Pricing Engine

Fixed transaction percentages are removed from the live money path.

Every fee is produced from an active `PricingRule`:

```
provider cost
+ network cost
+ operational cost
+ risk load
+ SawaPay margin
= raw cost-based fee
```

The result is then constrained by configured customer-price guardrails:

- minimum effective basis points;
- maximum effective basis points;
- optional absolute minimum/maximum fees.

If real provider + operating cost is above the configured customer ceiling, SawaPay fails with
`PRICING_GUARDRAIL_CONFLICT` instead of processing a loss-making or misleading price.

Risk load varies with the risk score. Provider cost varies with the selected route. Flat costs make the
effective percentage vary by transaction size. Therefore the customer fee is not a fixed percentage.

Every completed priced transaction stores a `PricingQuote` containing:

- rule used;
- provider cost;
- network cost;
- operational cost;
- risk cost;
- SawaPay margin;
- final fee;
- effective basis points;
- risk score;
- charge mode;
- formula breakdown.

Default rules are conservative bootstrap policies and are editable/replaceable through the admin control plane.

## Phase 11 — Limits, Risk & Fraud Engine

Risk is evaluated before money movement in a per-user serializable transaction.

Supported rule metrics:

- single transaction USD equivalent;
- transaction count within a time window;
- outgoing USD-equivalent volume within a time window;
- failed transaction-PIN attempts;
- open high/critical compliance cases.

Rules can return:

- `ALLOW`;
- `REVIEW`;
- `BLOCK`.

Every assessment persists a `RiskDecision`, including score, USD exposure and reasons. REVIEW/BLOCK
automatically creates a fraud/compliance case for operations staff.

A REVIEW or BLOCK decision prevents money movement. The decision remains persisted even though the
financial transaction is not created.

The existing personal daily limit remains an additional hard limit and is calculated from stored
USD-equivalent outgoing transaction values.

## Phase 12 — Payment Orchestration & Smart Router

External collection/payout rails use `PaymentRoute`.

A route defines:

- provider;
- collection or payout flow;
- currency;
- optional country;
- min/max transaction amount;
- provider flat + basis-point cost;
- priority;
- success rate;
- latency;
- health;
- active state.

The router removes routes that are:

- inactive;
- DOWN;
- outside amount/currency/country scope;
- administratively disabled;
- not backed by a configured runtime provider adapter.

Eligible routes are ranked using:

- operator priority;
- success rate;
- health penalty;
- provider cost penalty;
- latency penalty.

The selected route is persisted as a `RoutingDecision` with its score and rationale.

Client-supplied provider preference is only a preference/filter. It cannot make an unavailable or
unconfigured provider eligible.

Mobile-money deposits require a configured eligible collection route before pending funds are created.
Mobile-money withdrawals require a configured eligible payout route. Manual bank/agent flows may remain
pending for reconciliation when no external provider was requested.

## Cross-border classification

The customer no longer declares whether a transfer is cross-border.

SawaPay compares verified sender and recipient country codes. If either verified country is missing, the
transfer fails closed with `COUNTRY_DATA_REQUIRED`.

## Admin control plane

- `/admin/pricing` — pricing rules and recent quotes.
- `/admin/risk` — risk rules and recent risk decisions.
- `/admin/routes` — payment routes, runtime provider status, health and recent routing decisions.

All rule and route mutations are audited.

## CI invariants

The Phase 10–12 integration test verifies:

1. a default dynamic internal-transfer quote;
2. fee component/effective-bps output;
3. a pricing ceiling that refuses loss-making provider cost;
4. REVIEW escalation for a large transaction;
5. persistence of the risk decision and compliance case;
6. subsequent BLOCK when a high-risk case remains open;
7. route ranking by health/cost/quality;
8. fail-closed routing when a route has no configured runtime adapter.

This runs after all PostgreSQL migrations and after the existing financial-core integration test.
