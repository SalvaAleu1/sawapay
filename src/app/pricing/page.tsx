import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";

const fees = [
  { title: "Standard transfer", rate: "3.5%", body: "Sending money between two SawaPay accounts in the same country." },
  { title: "Cross-border transfer", rate: "4.5%", body: "Sending money to a SawaPay account in a different supported country." },
  { title: "Merchant payment", rate: "2%", body: "Paying a SawaPay business or merchant, deducted from the merchant's settlement." },
  { title: "Withdrawal", rate: "3.5%", body: "Withdrawing to mobile money, bank, or an authorized vendor." }
];

export default function PricingPage() {
  return (
    <div>
      <SiteHeader />
      <section className="container-page pt-14 pb-8">
        <h1 className="text-4xl font-bold text-ink-900">Transparent pricing</h1>
        <p className="mt-3 max-w-xl text-ink-800/70">
          Every fee is calculated by SawaPay's backend and shown to you before you confirm any
          transaction. No hidden charges.
        </p>
      </section>

      <section className="container-page pb-14 grid md:grid-cols-2 gap-6">
        {fees.map((f) => (
          <div key={f.title} className="card p-6">
            <div className="flex items-baseline justify-between">
              <div className="font-semibold text-ink-900">{f.title}</div>
              <div className="text-2xl font-bold text-brand-700">{f.rate}</div>
            </div>
            <p className="mt-2 text-sm text-ink-800/70">{f.body}</p>
          </div>
        ))}
      </section>

      <section className="bg-white border-y border-sand-100">
        <div className="container-page py-14">
          <h2 className="text-xl font-bold text-ink-900">Cards</h2>
          <div className="mt-4 card p-6 max-w-xl">
            <div className="flex items-center justify-between">
              <div className="font-semibold text-ink-900">SawaPay Card</div>
              <span className="badge badge-soon">Coming soon</span>
            </div>
            <p className="mt-2 text-sm text-ink-800/70">
              Planned pricing: $2/month or $7 one-time. Card issuing will only go live once a real
              card program partner is integrated — SawaPay does not display card products as active
              until then.
            </p>
          </div>
        </div>
      </section>
      <SiteFooter />
    </div>
  );
}
