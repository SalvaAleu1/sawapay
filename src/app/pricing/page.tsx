import type { Metadata } from "next";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";

export const metadata: Metadata = {
  title: "Pricing & Payment Fees",
  description: "Review SawaPay pricing information for personal payments, business collection, and developer payment services.",
  alternates: { canonical: "/pricing" },
  openGraph: {
    title: "Pricing & Payment Fees",
    description: "Review SawaPay pricing information for personal payments, business collection, and developer payment services.",
    url: "https://sawapay.ltd/pricing",
    siteName: "SawaPay",
    type: "website"
  }
};

export default function PricingPage() {
  return (
    <div>
      <SiteHeader />
      <main>
        <section className="container-page py-16 md:py-20">
          <span className="badge badge-available">Pricing</span>
          <h1 className="mt-5 max-w-2xl text-4xl font-extrabold tracking-tight text-ink-950 md:text-5xl">Know the cost before you confirm.</h1>
          <p className="mt-5 max-w-2xl leading-7 text-ink-800/60">SawaPay calculates pricing at the time of a transaction using the payment route and transaction context. You see the applicable charge before you approve the payment.</p>
        </section>
        <section className="border-y border-black/5 bg-white">
          <div className="container-page grid gap-4 py-14 md:grid-cols-3">
            {[
              ["Clear review", "Review the amount, applicable charge and total before final confirmation."],
              ["Context-aware", "The price can vary by transaction type, destination and payment route."],
              ["Always current", "The confirmation screen shows the price that applies to that transaction at that moment."]
            ].map(([title,body]) => <article key={title} className="rounded-2xl border border-black/5 p-6"><h2 className="font-bold text-ink-950">{title}</h2><p className="mt-2 text-sm leading-6 text-ink-800/60">{body}</p></article>)}
          </div>
        </section>
        <section className="container-page py-16 text-center">
          <h2 className="text-2xl font-extrabold text-ink-950">See the details before you move money.</h2>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-ink-800/60">SawaPay keeps pricing inside the transaction flow so you can review the current cost before confirming.</p>
          <Link href="/register" className="btn-primary mt-6">Create account</Link>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
