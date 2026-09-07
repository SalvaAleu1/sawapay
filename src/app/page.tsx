import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";

const capabilities = [
  { title: "Move money", body: "Send and receive through a single account experience with clear confirmation at every step." },
  { title: "Manage balances", body: "Keep supported currencies organized in one place and exchange when you need to." },
  { title: "Get paid", body: "Use business payment tools for in-person, link-based, and online collection." },
  { title: "Build payments", body: "Connect products to SawaPay with developer tools, checkout, API access, and webhooks." }
];

const trust = [
  "Separate transaction approval controls",
  "Account verification workflows",
  "Clear activity and transaction history",
  "Business and developer payment tools"
];

export default function HomePage() {
  return (
    <div>
      <SiteHeader />
      <main>
        <section className="overflow-hidden bg-ink-950 text-white">
          <div className="container-page grid gap-12 py-16 md:py-24 lg:grid-cols-[1.05fr_.95fr] lg:items-center lg:py-28">
            <div>
              <span className="inline-flex rounded-full border border-white/10 bg-white/[0.06] px-3 py-1.5 text-xs font-bold text-brand-100">
                Payments designed for African markets
              </span>
              <h1 className="mt-6 max-w-3xl text-4xl font-extrabold tracking-[-0.045em] sm:text-5xl lg:text-6xl lg:leading-[1.02]">
                Your money, business and payments — in one place.
              </h1>
              <p className="mt-6 max-w-2xl text-base leading-7 text-white/66 sm:text-lg">
                SawaPay brings personal payments, business collection, currency tools and developer infrastructure into one modern financial experience.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link href="/register" className="rounded-xl bg-white px-5 py-3 text-sm font-bold text-ink-950 transition hover:-translate-y-0.5">
                  Create account
                </Link>
                <Link href="/business" className="rounded-xl border border-white/15 bg-white/[0.04] px-5 py-3 text-sm font-bold text-white transition hover:bg-white/[0.08]">
                  Explore business
                </Link>
              </div>
              <p className="mt-5 text-xs text-white/42">Service availability depends on market coverage and completed account verification.</p>
            </div>

            <div className="relative mx-auto w-full max-w-xl">
              <div className="absolute -inset-8 rounded-[3rem] bg-brand-500/10 blur-3xl" />
              <div className="relative rounded-[2rem] border border-white/10 bg-white/[0.07] p-3 shadow-2xl backdrop-blur">
                <div className="rounded-[1.5rem] bg-white p-5 text-ink-950 sm:p-7">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-xs font-semibold text-ink-800/45">Available balance</p>
                      <p className="mt-2 text-3xl font-extrabold tracking-tight">••••••</p>
                    </div>
                    <span className="rounded-full bg-brand-50 px-3 py-1 text-xs font-bold text-brand-800">SawaPay</span>
                  </div>
                  <div className="mt-7 grid grid-cols-4 gap-2 text-center">
                    {["Send","Receive","Pay","Exchange"].map((label) => (
                      <div key={label} className="rounded-xl bg-sand-50 px-2 py-3">
                        <div className="mx-auto h-8 w-8 rounded-full bg-brand-100" />
                        <p className="mt-2 text-[11px] font-bold text-ink-800/70">{label}</p>
                      </div>
                    ))}
                  </div>
                  <div className="mt-6 rounded-2xl border border-black/5 p-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-bold">Recent activity</p>
                        <p className="mt-1 text-xs text-ink-800/45">Your latest transactions appear here</p>
                      </div>
                      <span className="h-9 w-9 rounded-xl bg-brand-50" />
                    </div>
                    <div className="mt-4 space-y-3">
                      {[1,2,3].map((item) => (
                        <div key={item} className="flex items-center gap-3">
                          <span className="h-9 w-9 rounded-full bg-sand-50" />
                          <div className="flex-1">
                            <div className="h-2.5 w-24 rounded bg-ink-900/10" />
                            <div className="mt-2 h-2 w-16 rounded bg-ink-900/[0.06]" />
                          </div>
                          <div className="h-2.5 w-14 rounded bg-brand-600/12" />
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="container-page py-16 md:py-20">
          <div className="max-w-2xl">
            <p className="text-sm font-extrabold uppercase tracking-[0.16em] text-brand-700">One financial platform</p>
            <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-ink-950 md:text-4xl">Built around what people and businesses actually need.</h2>
            <p className="mt-4 leading-7 text-ink-800/60">Simple daily payments on the front. Strong transaction controls, verification, records and business tools underneath.</p>
          </div>
          <div className="mt-10 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            {capabilities.map((item, index) => (
              <article key={item.title} className="card p-6">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-sm font-extrabold text-brand-700">0{index + 1}</span>
                <h3 className="mt-5 text-lg font-bold text-ink-950">{item.title}</h3>
                <p className="mt-2 text-sm leading-6 text-ink-800/60">{item.body}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="border-y border-black/5 bg-white">
          <div className="container-page grid gap-10 py-16 md:grid-cols-[.9fr_1.1fr] md:items-center md:py-20">
            <div>
              <p className="text-sm font-extrabold uppercase tracking-[0.16em] text-brand-700">For everyday money</p>
              <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-ink-950">A cleaner way to manage everyday payments.</h2>
              <p className="mt-4 leading-7 text-ink-800/60">
                Keep your balances, transfers, payments, exchange and transaction history together instead of moving between disconnected services.
              </p>
              <Link href="/personal" className="btn-secondary mt-6">Explore personal</Link>
            </div>
            <div className="soft-panel grid gap-3 p-5 sm:grid-cols-2">
              {trust.map((item) => (
                <div key={item} className="rounded-2xl bg-white p-5 shadow-sm">
                  <span className="block h-9 w-9 rounded-xl bg-brand-100" />
                  <p className="mt-4 text-sm font-bold text-ink-950">{item}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="container-page py-16 md:py-20">
          <div className="grid gap-6 lg:grid-cols-2">
            <article className="overflow-hidden rounded-[1.7rem] bg-brand-900 p-7 text-white md:p-9">
              <p className="text-sm font-bold text-brand-100">SawaPay Business</p>
              <h2 className="mt-3 text-3xl font-extrabold tracking-tight">Accept payments without making your customers work for it.</h2>
              <p className="mt-4 max-w-xl leading-7 text-white/65">Collect through payment links, QR, checkout and merchant payment flows, then manage activity from one business dashboard.</p>
              <Link href="/business" className="mt-7 inline-flex rounded-xl bg-white px-5 py-3 text-sm font-bold text-brand-900">Explore business</Link>
            </article>
            <article className="overflow-hidden rounded-[1.7rem] bg-ink-950 p-7 text-white md:p-9">
              <p className="text-sm font-bold text-brand-100">SawaPay Developers</p>
              <h2 className="mt-3 text-3xl font-extrabold tracking-tight">Payments infrastructure your product can grow into.</h2>
              <p className="mt-4 max-w-xl leading-7 text-white/65">Use scoped API access, hosted checkout, webhooks and idempotent money-movement endpoints through the developer platform.</p>
              <Link href="/developers" className="mt-7 inline-flex rounded-xl border border-white/15 px-5 py-3 text-sm font-bold text-white">Build with SawaPay</Link>
            </article>
          </div>
        </section>

        <section className="container-page pb-20">
          <div className="rounded-[1.8rem] border border-brand-200 bg-brand-50 px-6 py-12 text-center md:px-12 md:py-14">
            <h2 className="text-3xl font-extrabold tracking-tight text-ink-950">A financial experience that feels simple from the first tap.</h2>
            <p className="mx-auto mt-4 max-w-2xl text-sm leading-6 text-ink-800/60">Create an account for yourself, open one for your business, or connect your product through the developer platform.</p>
            <div className="mt-7 flex flex-wrap justify-center gap-3">
              <Link href="/register" className="btn-primary">Get started</Link>
              <Link href="/security" className="btn-secondary">See how SawaPay protects accounts</Link>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
