import type { Metadata } from "next";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";

export const metadata: Metadata = {
  title: "Payment API & Developer Integration",
  description: "Integrate SawaPay into your product with developer APIs, hosted checkout, scoped API keys, and payment webhooks for supported flows.",
  alternates: { canonical: "/developers" },
  openGraph: {
    title: "Payment API & Developer Integration",
    description: "Integrate SawaPay into your product with developer APIs, hosted checkout, scoped API keys, and payment webhooks for supported flows.",
    url: "https://sawapay.ltd/developers",
    siteName: "SawaPay",
    type: "website"
  }
};

const capabilities = [
  ["Cards + SawaPay Wallet", "Use one SawaPay checkout integration to accept SawaPay Wallet and card payments whenever an approved card-acquiring route is enabled for the merchant."],
  ["Scoped API keys", "Create application credentials with explicit permissions for supported payment operations."],
  ["Hosted checkout", "Send customers to a SawaPay-hosted checkout so sensitive card entry can remain on an approved tokenized or acquirer-hosted payment surface."],
  ["Signed webhooks", "Receive signed payment lifecycle events with persisted delivery attempts and safe retries."],
  ["Idempotency", "Retry supported payment requests without creating duplicate SawaPay transactions."],
  ["Merchant settlement", "Track gross payments, SawaPay fees, net settlement and refunds from the business dashboard."],
  ["Provider-neutral routing", "SawaPay can route card acquiring through an approved upstream provider without forcing merchants to rebuild their integration."],
  ["Sandbox and production", "Keep development and production credentials separated, with live card acceptance enabled only after the acquiring route is approved and configured."],
  ["Transaction API", "Read payment and transaction status through the developer API and reconcile against SawaPay references."]
];

export default function DevelopersPage() {
  return (
    <div>
      <SiteHeader />
      <main>
        <section className="bg-ink-950 text-white">
          <div className="container-page grid gap-12 py-16 md:grid-cols-[1fr_.9fr] md:items-center md:py-20">
            <div>
              <span className="inline-flex rounded-full bg-white/[0.07] px-3 py-1.5 text-xs font-bold text-brand-100">SawaPay for Developers</span>
              <h1 className="mt-5 text-4xl font-extrabold tracking-tight md:text-5xl">Accept payments with one SawaPay integration.</h1>
              <p className="mt-5 max-w-xl leading-7 text-white/65">Businesses and developers can create hosted checkout sessions, accept SawaPay Wallet payments, enable card acceptance through approved acquiring partners, receive signed webhooks and manage settlement from one platform.</p>
              <div className="mt-7 flex flex-wrap gap-3">
                <Link href="/register?type=business" className="rounded-xl bg-white px-5 py-3 text-sm font-bold text-ink-950">Create business account</Link>
                <Link href="/docs" className="rounded-xl border border-white/15 px-5 py-3 text-sm font-bold">Read documentation</Link>
              </div>
            </div>
            <div className="rounded-[1.6rem] border border-white/10 bg-white/[0.05] p-5 font-mono text-sm">
              {["POST  /api/v1/checkout/sessions","POST  /api/v1/payments","GET   /api/v1/transactions","POST  /api/v1/refunds","WEBHOOK  checkout.completed"].map((line) => (
                <div key={line} className="border-b border-white/[0.07] px-3 py-3 last:border-0">{line}</div>
              ))}
            </div>
          </div>
        </section>
        <section className="container-page py-14">
          <div className="mb-8 max-w-2xl">
            <p className="text-xs font-extrabold uppercase tracking-[0.14em] text-brand-700">Payment gateway</p>
            <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-ink-950">One checkout. Multiple payment rails.</h2>
            <p className="mt-3 leading-7 text-ink-800/60">Merchants integrate with SawaPay rather than directly coupling their application to a specific card processor. SawaPay Wallet remains native to the platform, while card processing is activated only through a configured acquiring route that can legally serve the merchant.</p>
          </div>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {capabilities.map(([title, body]) => (
              <article key={title} className="card p-6">
                <h3 className="font-bold text-ink-950">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-ink-800/60">{body}</p>
              </article>
            ))}
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
