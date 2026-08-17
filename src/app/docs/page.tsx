import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";

const endpoints = [
  {
    method: "POST",
    path: "/api/v1/transfers",
    body: `{ "recipientAccountNumber": "SP100042", "amount": "25.00", "currencyCode": "USD" }`,
    notes: "Requires Authorization: Bearer <secret key> and an Idempotency-Key header. Moves money from the authenticated developer's linked SawaPay account to the recipient."
  },
  {
    method: "POST",
    path: "/api/v1/payments",
    body: `{ "merchantCode": "SPM10001", "amount": "25.00", "currencyCode": "USD" }`,
    notes: "Pays a merchant on behalf of the authenticated developer account. 2% merchant fee applies."
  },
  {
    method: "GET",
    path: "/api/v1/accounts/me",
    body: null,
    notes: "Returns the developer's linked SawaPay account details and KYC status."
  },
  {
    method: "GET",
    path: "/api/v1/wallets/me/balances",
    body: null,
    notes: "Returns current balances by currency for the developer's linked account."
  },
  {
    method: "GET",
    path: "/api/v1/exchange-rates",
    body: null,
    notes: "Returns currently active exchange rates set by SawaPay administrators."
  },
  {
    method: "POST",
    path: "/api/v1/withdrawals",
    body: `{ "amount": "10.00", "currencyCode": "USD", "channel": "bank", "destinationDetail": "..." }`,
    notes: "Initiates a withdrawal. 3.5% fee applies. Requires Idempotency-Key."
  }
];

export default function DocsPage() {
  return (
    <div>
      <SiteHeader />
      <section className="container-page pt-14 pb-8">
        <h1 className="text-4xl font-bold text-ink-900">API Documentation</h1>
        <p className="mt-3 max-w-2xl text-ink-800/70">
          The public SawaPay REST API. All financial endpoints share the exact same ledger, fee
          engine, and validation as the SawaPay web app — there is no separate, less-audited path.
        </p>
      </section>

      <section className="container-page pb-10">
        <h2 className="text-lg font-semibold text-ink-900 mb-2">Authentication</h2>
        <p className="text-sm text-ink-800/70 max-w-2xl">
          Send your secret key as a bearer token: <code className="rounded bg-sand-100 px-1.5 py-0.5">Authorization: Bearer sk_test_...</code>.
          Sandbox keys (<code>sk_test_</code>) and production keys (<code>sk_live_</code>) are issued
          per application from your Developer Dashboard. Never embed a secret key in frontend code.
        </p>
      </section>

      <section className="container-page pb-10">
        <h2 className="text-lg font-semibold text-ink-900 mb-2">Idempotency</h2>
        <p className="text-sm text-ink-800/70 max-w-2xl">
          Every POST endpoint that moves money accepts an <code className="rounded bg-sand-100 px-1.5 py-0.5">Idempotency-Key</code> header.
          Retrying the same request with the same key returns the original result instead of creating a duplicate transaction.
        </p>
      </section>

      <section className="bg-white border-y border-sand-100">
        <div className="container-page py-14 space-y-8">
          <h2 className="text-lg font-semibold text-ink-900">Endpoints</h2>
          {endpoints.map((e) => (
            <div key={e.path} className="card p-5">
              <div className="flex items-center gap-3">
                <span className="rounded bg-brand-100 text-brand-800 text-xs font-bold px-2 py-1">{e.method}</span>
                <code className="font-mono text-sm">{e.path}</code>
              </div>
              {e.body && (
                <pre className="mt-3 rounded-lg bg-ink-950 text-white text-xs p-3 overflow-x-auto"><code>{e.body}</code></pre>
              )}
              <p className="mt-3 text-sm text-ink-800/70">{e.notes}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="container-page py-14">
        <h2 className="text-lg font-semibold text-ink-900 mb-2">Errors</h2>
        <pre className="card p-4 text-xs overflow-x-auto"><code>{`{
  "success": false,
  "error": { "code": "INSUFFICIENT_BALANCE", "message": "Insufficient balance" }
}`}</code></pre>
      </section>

      <SiteFooter />
    </div>
  );
}
