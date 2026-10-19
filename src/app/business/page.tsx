import type { Metadata } from "next";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";

export const metadata: Metadata = {
  title: "Business Payments, Payment Links & QR",
  description: "Help customers pay with SawaPay business tools, including payment links, QR payments, hosted checkout, and a business dashboard.",
  alternates: { canonical: "/business" },
  openGraph: {
    title: "Business Payments, Payment Links & QR",
    description: "Help customers pay with SawaPay business tools, including payment links, QR payments, hosted checkout, and a business dashboard.",
    url: "https://sawapay.ltd/business",
    siteName: "SawaPay",
    type: "website"
  }
};

const features = [
  ["Payment links", "Create payment pages you can share with customers."],
  ["QR payments", "Accept in-person SawaPay payments with a business QR."],
  ["Hosted checkout", "Use a focused SawaPay checkout for online customer payments."],
  ["Business dashboard", "Manage customer payments, balances, refunds and activity."],
  ["Refunds", "Issue eligible refunds from your business transaction history."],
  ["Developer tools", "Connect your product using applications, API keys and webhooks."]
];

export default function BusinessPage() {
  return (
    <div>
      <SiteHeader />
      <main>
        <section className="container-page grid gap-10 py-14 sm:py-16 lg:grid-cols-[1fr_.85fr] lg:items-center lg:py-20">
          <div>
            <span className="badge badge-available">Business</span>
            <h1 className="mt-5 max-w-2xl text-4xl font-extrabold tracking-tight text-ink-950 sm:text-5xl">A business account that fits how you already work.</h1>
            <p className="mt-5 max-w-xl leading-7 text-ink-800/60">Operate SawaPay Business independently or link it to your verified personal account so you can switch between personal and business activity securely.</p>
            <div className="mt-7 grid gap-3 sm:grid-cols-2">
              <Link href="/register?type=business&mode=independent" className="rounded-2xl border border-black/5 bg-white p-5 shadow-sm transition hover:border-brand-300">
                <span className="text-sm font-extrabold text-ink-950">Independent business account</span>
                <span className="mt-1 block text-xs leading-5 text-ink-800/50">Separate sign-in and business identity.</span>
              </Link>
              <Link href="/business/create" className="rounded-2xl border border-brand-200 bg-brand-50 p-5 transition hover:border-brand-400">
                <span className="text-sm font-extrabold text-brand-900">Link to my personal account</span>
                <span className="mt-1 block text-xs leading-5 text-brand-900/60">For verified SawaPay personal users.</span>
              </Link>
            </div>
          </div>
          <div className="rounded-[1.8rem] bg-ink-950 p-6 text-white shadow-2xl sm:p-8">
            <div className="flex items-center justify-between"><div><p className="text-xs text-white/45">Business overview</p><p className="mt-1 text-xl font-bold">Your business</p></div><span className="rounded-full bg-brand-500/15 px-3 py-1 text-xs font-bold text-brand-100">Dashboard</span></div>
            <div className="mt-6 grid grid-cols-3 gap-2">{["Links","Checkout","QR"].map((label)=><div key={label} className="rounded-xl bg-white/[0.07] p-3 text-center text-xs font-bold">{label}</div>)}</div>
            <div className="mt-5 rounded-2xl bg-white/[0.05] p-4"><p className="text-xs text-white/45">Customer payments</p><div className="mt-4 space-y-3">{[1,2,3].map(i=><div key={i} className="h-9 rounded-xl bg-white/[0.055]"/>)}</div></div>
          </div>
        </section>
        <section className="border-y border-black/5 bg-white"><div className="container-page grid gap-4 py-14 sm:grid-cols-2 lg:grid-cols-3">{features.map(([title,body])=><article key={title} className="rounded-2xl border border-black/5 p-5"><h2 className="font-bold text-ink-950">{title}</h2><p className="mt-2 text-sm leading-6 text-ink-800/60">{body}</p></article>)}</div></section>
        <section className="container-page py-14 sm:py-16"><div className="rounded-[1.6rem] bg-brand-50 p-6 sm:p-8 md:flex md:items-center md:justify-between md:gap-8"><div><h2 className="text-2xl font-extrabold text-ink-950">Choose the account structure that matches your business.</h2><p className="mt-2 max-w-2xl text-sm leading-6 text-ink-800/60">Independent accounts keep business access separate. Linked accounts let a verified personal user move between personal and business dashboards.</p></div><Link href="/register?type=business&mode=independent" className="btn-primary mt-5 shrink-0 md:mt-0">Open business account</Link></div></section>
      </main>
      <SiteFooter />
    </div>
  );
}
