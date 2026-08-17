import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";

const codeExample = `curl https://api.sawapay.example/api/v1/transfers \\
  -X POST \\
  -H "Authorization: Bearer sk_test_xxx" \\
  -H "Content-Type: application/json" \\
  -H "Idempotency-Key: 3f29f1a2-6b7e-4e2a-9c1a-2b7b6b2f9e11" \\
  -d '{
    "recipientAccountNumber": "SP100042",
    "amount": "25.00",
    "currencyCode": "USD"
  }'`;

const capabilities = [
  "Sandbox and production environments per application",
  "Publishable + secret API key pairs, rotated on demand",
  "Payments, transfers, merchant, and account APIs",
  "Webhooks for every transaction lifecycle event",
  "Idempotency keys on every money-movement endpoint",
  "SawaPay Checkout for hosted, mobile-first payment pages",
  "Full API logs and usage monitoring"
];

export default function DevelopersPage() {
  return (
    <div>
      <SiteHeader />
      <section className="container-page pt-14 pb-10 grid md:grid-cols-2 gap-10 items-center">
        <div>
          <span className="badge badge-available">SawaPay for Developers</span>
          <h1 className="mt-4 text-4xl font-bold text-ink-900">Build payments into your app with SawaPay.</h1>
          <p className="mt-4 text-ink-800/70">
            The same wallet, ledger, and financial rules that power the SawaPay app — available as a
            clean REST API for your own product.
          </p>
          <div className="mt-7 flex gap-3">
            <Link href="/register?type=business" className="btn-primary">Create Developer Account</Link>
            <Link href="/docs" className="btn-secondary">Read the docs</Link>
          </div>
        </div>
        <pre className="card p-5 text-xs text-ink-50 bg-ink-950 overflow-x-auto"><code>{codeExample}</code></pre>
      </section>

      <section className="bg-white border-y border-sand-100">
        <div className="container-page py-14 grid md:grid-cols-2 gap-x-10 gap-y-4">
          {capabilities.map((c) => (
            <div key={c} className="flex items-start gap-3 text-sm text-ink-800/85">
              <span className="mt-1 h-1.5 w-1.5 rounded-full bg-brand-500 shrink-0" />
              {c}
            </div>
          ))}
        </div>
      </section>

      <section className="container-page py-14">
        <h2 className="text-xl font-bold text-ink-900">Every rule the app follows, your integration follows too</h2>
        <p className="mt-2 max-w-2xl text-sm text-ink-800/70">
          Developer API requests hit the exact same ledger, fee engine, and daily-limit checks as the
          SawaPay web app (spec rule: "Developer APIs must follow the same financial rules as the web
          application"). There is no separate, less-audited path for API money movement.
        </p>
      </section>
      <SiteFooter />
    </div>
  );
}
