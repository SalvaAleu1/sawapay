import type { Metadata } from "next";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";

export const metadata: Metadata = {
  title: "Digital Wallet & Personal Payments",
  description: "Explore SawaPay personal wallet tools for sending and receiving money, managing supported currency balances, and paying businesses.",
  alternates: { canonical: "/personal" },
  openGraph: {
    title: "Digital Wallet & Personal Payments",
    description: "Explore SawaPay personal wallet tools for sending and receiving money, managing supported currency balances, and paying businesses.",
    url: "https://sawapay.ltd/personal",
    siteName: "SawaPay",
    type: "website"
  }
};

const features = [
  ["Send and receive", "Move money between SawaPay accounts with a clear review step before confirmation."],
  ["Hold supported currencies", "Keep balances organized in one account and view each currency separately."],
  ["Pay businesses", "Use merchant payment flows and QR where available."],
  ["Exchange", "Review the exchange result before confirming a currency conversion."],
  ["Activity history", "See transaction status, references and details in one searchable account history."],
  ["Account security", "Use a separate transaction PIN and optional two-factor authentication."]
];

export default function PersonalPage() {
  return (
    <div>
      <SiteHeader />
      <main>
        <section className="container-page grid gap-10 py-16 md:grid-cols-[1fr_.8fr] md:items-center md:py-20">
          <div>
            <span className="badge badge-available">Personal</span>
            <h1 className="mt-5 max-w-2xl text-4xl font-extrabold tracking-tight text-ink-950 md:text-5xl">Everyday payments, without the clutter.</h1>
            <p className="mt-5 max-w-xl text-base leading-7 text-ink-800/60">Manage transfers, balances, payments and exchange from one SawaPay account with clear controls around every financial action.</p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link href="/register?type=personal" className="btn-primary">Create personal account</Link>
              <Link href="/security" className="btn-secondary">Security</Link>
            </div>
          </div>
          <div className="soft-panel p-6 md:p-8">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-brand-700">Your account home</p>
            <div className="mt-5 rounded-2xl bg-ink-950 p-6 text-white">
              <p className="text-xs text-white/45">Balance</p>
              <p className="mt-2 text-3xl font-extrabold">••••••</p>
              <div className="mt-6 grid grid-cols-3 gap-2">
                {["Send","Receive","Pay"].map((label) => <div key={label} className="rounded-xl bg-white/[0.07] px-2 py-3 text-center text-xs font-bold">{label}</div>)}
              </div>
            </div>
          </div>
        </section>
        <section className="border-y border-black/5 bg-white">
          <div className="container-page grid gap-4 py-14 md:grid-cols-2 lg:grid-cols-3">
            {features.map(([title,body]) => (
              <article key={title} className="rounded-2xl border border-black/5 p-5">
                <h2 className="font-bold text-ink-950">{title}</h2>
                <p className="mt-2 text-sm leading-6 text-ink-800/60">{body}</p>
              </article>
            ))}
          </div>
        </section>
        <section className="container-page py-16 text-center">
          <h2 className="text-2xl font-extrabold tracking-tight text-ink-950">Start with the essentials. Add more as your needs grow.</h2>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-ink-800/60">Features appear in your account based on verification status, market availability and supported payment partners.</p>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
