import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";

const features = [
  ["Payment links", "Create a simple payment page you can share with customers."],
  ["QR payments", "Make in-person payment collection easier from a SawaPay account."],
  ["Hosted checkout", "Offer a focused SawaPay payment experience for online customers."],
  ["Business dashboard", "Track customer payments, balances, refunds and transaction activity."],
  ["Refunds", "Issue eligible partial or full refunds from the business transaction history."],
  ["Developer tools", "Create applications, API keys and webhooks when you are ready to integrate."]
];

export default function BusinessPage() {
  return (
    <div>
      <SiteHeader />
      <main>
        <section className="container-page grid gap-10 py-16 md:grid-cols-[1fr_.85fr] md:items-center md:py-20">
          <div>
            <span className="badge badge-available">Business</span>
            <h1 className="mt-5 max-w-2xl text-4xl font-extrabold tracking-tight text-ink-950 md:text-5xl">Get paid in more ways. Manage it in one place.</h1>
            <p className="mt-5 max-w-xl leading-7 text-ink-800/60">SawaPay Business brings customer payments, collection tools, transaction history and developer access into one business account.</p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link href="/register?type=business" className="btn-primary">Open business account</Link>
              <Link href="/developers" className="btn-secondary">Developer platform</Link>
            </div>
          </div>
          <div className="rounded-[1.8rem] bg-ink-950 p-6 text-white shadow-2xl md:p-8">
            <div className="flex items-center justify-between">
              <div><p className="text-xs text-white/45">Business overview</p><p className="mt-1 text-xl font-bold">Your business</p></div>
              <span className="rounded-full bg-brand-500/15 px-3 py-1 text-xs font-bold text-brand-100">Dashboard</span>
            </div>
            <div className="mt-6 grid grid-cols-3 gap-2">
              {["Links","Checkout","QR"].map((label) => <div key={label} className="rounded-xl bg-white/[0.07] p-3 text-center text-xs font-bold">{label}</div>)}
            </div>
            <div className="mt-5 rounded-2xl bg-white/[0.05] p-4">
              <p className="text-xs text-white/45">Customer payments</p>
              <div className="mt-4 space-y-3">{[1,2,3].map(i => <div key={i} className="h-9 rounded-xl bg-white/[0.055]" />)}</div>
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
        <section className="container-page py-16">
          <div className="rounded-[1.6rem] bg-brand-50 p-7 md:flex md:items-center md:justify-between md:gap-8">
            <div><h2 className="text-2xl font-extrabold text-ink-950">From first payment to full integration.</h2><p className="mt-2 max-w-2xl text-sm leading-6 text-ink-800/60">Start with simple collection tools, then connect SawaPay to your website or application when your business is ready.</p></div>
            <Link href="/register?type=business" className="btn-primary mt-5 shrink-0 md:mt-0">Get started</Link>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
