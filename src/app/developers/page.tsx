import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";

const capabilities = [
  ["Scoped API keys", "Create application credentials with explicit permissions for supported payment operations."],
  ["Hosted checkout", "Send customers to a focused SawaPay checkout instead of building sensitive payment UI yourself."],
  ["Webhooks", "Receive signed lifecycle events and use persisted delivery attempts for reliable integration."],
  ["Idempotency", "Retry supported money-movement requests without creating duplicate transactions."],
  ["Transactions", "Read payment and transaction status through the developer API."],
  ["Sandbox workflow", "Keep development and production application credentials separated."]
];

export default function DevelopersPage() {
  return (
    <div>
      <SiteHeader />
      <main>
        <section className="bg-ink-950 text-white">
          <div className="container-page grid gap-12 py-16 md:grid-cols-[1fr_.9fr] md:items-center md:py-20">
            <div>
              <span className="inline-flex rounded-full bg-white/[0.07] px-3 py-1.5 text-xs font-bold text-brand-100">Developer platform</span>
              <h1 className="mt-5 text-4xl font-extrabold tracking-tight md:text-5xl">Build payments into your product with SawaPay.</h1>
              <p className="mt-5 max-w-xl leading-7 text-white/65">Use API access, hosted checkout and signed webhooks on top of the same payment platform that powers SawaPay accounts.</p>
              <div className="mt-7 flex flex-wrap gap-3">
                <Link href="/register?type=business" className="rounded-xl bg-white px-5 py-3 text-sm font-bold text-ink-950">Create business account</Link>
                <Link href="/docs" className="rounded-xl border border-white/15 px-5 py-3 text-sm font-bold">Read documentation</Link>
              </div>
            </div>
            <div className="rounded-[1.6rem] border border-white/10 bg-white/[0.05] p-5 font-mono text-sm">
              {["POST  /api/v1/checkout/sessions","POST  /api/v1/payments","POST  /api/v1/transfers","GET   /api/v1/transactions","POST  /api/v1/refunds"].map((line) => (
                <div key={line} className="border-b border-white/[0.07] px-3 py-3 last:border-0">{line}</div>
              ))}
            </div>
          </div>
        </section>
        <section className="container-page grid gap-4 py-14 md:grid-cols-2 lg:grid-cols-3">
          {capabilities.map(([title,body]) => (
            <article key={title} className="card p-6">
              <h2 className="font-bold text-ink-950">{title}</h2>
              <p className="mt-2 text-sm leading-6 text-ink-800/60">{body}</p>
            </article>
          ))}
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
