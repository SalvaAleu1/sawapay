import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";

const endpoints = [
  ["POST", "/api/v1/checkout/sessions", "Create a hosted checkout session for SawaPay Wallet and any configured card acquiring rail."],
  ["POST", "/api/v1/payments", "Initiate a supported SawaPay merchant payment."],
  ["POST", "/api/v1/payments/:id/void", "Void an eligible card payment before capture when the acquiring provider supports it."],
  ["POST", "/api/v1/transfers", "Initiate an account transfer."],
  ["GET", "/api/v1/transactions", "Read wallet and merchant gateway transaction history available to the application."],
  ["GET", "/api/v1/wallets/me/balances", "Read supported wallet balances for the linked account."],
  ["GET", "/api/v1/exchange-rates", "Read currently active exchange-rate records."],
  ["POST", "/api/v1/withdrawals", "Initiate a supported withdrawal request."],
  ["POST", "/api/v1/refunds", "Create an eligible wallet or card-payment refund."]
];

export default function DocsPage() {
  return (
    <div>
      <SiteHeader />
      <main>
        <section className="container-page py-16">
          <p className="text-sm font-extrabold uppercase tracking-[0.14em] text-brand-700">Developer docs</p>
          <h1 className="mt-3 text-4xl font-extrabold tracking-tight text-ink-950">SawaPay API</h1>
          <p className="mt-4 max-w-2xl leading-7 text-ink-800/60">
            Use application credentials from your Developer Dashboard. Keep secret keys server-side and use a unique idempotency key for supported POST requests that move money.
          </p>
        </section>
        <section className="border-y border-black/5 bg-white">
          <div className="container-page py-14">
            <h2 className="text-xl font-extrabold text-ink-950">Core endpoints</h2>
            <div className="mt-6 overflow-hidden rounded-2xl border border-black/5">
              {endpoints.map(([method,path,description]) => (
                <div key={path} className="grid gap-2 border-b border-black/5 p-4 last:border-0 md:grid-cols-[80px_1fr_1.3fr] md:items-center">
                  <span className="w-fit rounded-lg bg-brand-50 px-2 py-1 text-xs font-extrabold text-brand-800">{method}</span>
                  <code className="text-sm font-semibold text-ink-950">{path}</code>
                  <p className="text-sm text-ink-800/60">{description}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
        <section className="container-page grid gap-4 py-14 md:grid-cols-2 lg:grid-cols-4">
          {[
            ["Authentication", "Use a secret application key as a bearer token on server-to-server requests."],
            ["Idempotency", "Reuse the same idempotency key only when retrying the same logical request."],
            ["Hosted card security", "When card acquiring is enabled for a checkout, customers enter card details on the acquiring provider's hosted page. SawaPay does not request raw PAN or CVV through its application routes."],
            ["Webhooks", "Verify the SawaPay signature before trusting merchant lifecycle events. Payment completion, refunds and card disputes may arrive asynchronously."]
          ].map(([title,body]) => (
            <article key={title} className="card p-5">
              <h2 className="font-bold">{title}</h2>
              <p className="mt-2 text-sm leading-6 text-ink-800/60">{body}</p>
            </article>
          ))}
        </section>
        <section className="border-t border-black/5 bg-white">
          <div className="container-page py-14">
            <h2 className="text-xl font-extrabold text-ink-950">Card gateway availability</h2>
            <p className="mt-3 max-w-3xl text-sm leading-7 text-ink-800/60">
              Card is shown at hosted checkout only when SawaPay has both an enabled card-acquiring route for the payment and a configured acquiring-provider integration. If no eligible acquiring rail is available, checkout remains available through supported SawaPay payment methods without simulating card acceptance.
            </p>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
