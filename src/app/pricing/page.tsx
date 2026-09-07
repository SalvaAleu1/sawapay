import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";

export default function PricingPage() {
  return (
    <div>
      <SiteHeader />
      <main>
        <section className="container-page py-16 md:py-20">
          <span className="badge badge-available">Pricing</span>
          <h1 className="mt-5 max-w-2xl text-4xl font-extrabold tracking-tight text-ink-950 md:text-5xl">Know the cost before you confirm.</h1>
          <p className="mt-5 max-w-2xl leading-7 text-ink-800/60">
            SawaPay calculates transaction pricing from the payment route, operating cost and risk context. The applicable amount is shown during the transaction review step before you approve it.
          </p>
        </section>
        <section className="border-y border-black/5 bg-white">
          <div className="container-page grid gap-4 py-14 md:grid-cols-3">
            {[
              ["Clear review", "See the transaction amount and applicable charges before final confirmation."],
              ["Route-aware", "Pricing can differ by transaction type, destination and payment route."],
              ["No stale public rate table", "Your transaction screen is the source of truth for the current price."]
            ].map(([title,body]) => (
              <article key={title} className="rounded-2xl border border-black/5 p-6">
                <h2 className="font-bold text-ink-950">{title}</h2>
                <p className="mt-2 text-sm leading-6 text-ink-800/60">{body}</p>
              </article>
            ))}
          </div>
        </section>
        <section className="container-page py-16 text-center">
          <h2 className="text-2xl font-extrabold text-ink-950">Ready to see SawaPay in action?</h2>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-ink-800/60">Create an account and SawaPay will show the applicable transaction details inside the payment flow.</p>
          <Link href="/register" className="btn-primary mt-6">Create account</Link>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
