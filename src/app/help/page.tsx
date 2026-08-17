import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";

const categories = [
  "Account", "KYC", "Sending money", "Receiving money", "Deposits", "Withdrawals",
  "Merchant payments", "Exchange", "Security", "Transaction PIN", "Business accounts", "API & developers"
];

const faqs = [
  ["How do I get a SawaPay account number?", "Register, verify your email/phone, and complete KYC. Once approved, SawaPay automatically generates your account number."],
  ["What is a transaction PIN?", "A 4-digit PIN, separate from your login password, required to authorize sends, withdrawals, and merchant payments. If you forget it, contact support — it cannot be self-service reset."],
  ["What's the daily limit on personal accounts?", "$10,000 (or currency-equivalent) per day for spending and withdrawals, enforced by SawaPay's backend."],
  ["Are all East African currencies live today?", "SawaPay currently operates in South Sudan. Other regional currencies are shown as \"Coming soon\" until they're actually live."]
];

export default function HelpPage() {
  return (
    <div>
      <SiteHeader />
      <section className="container-page pt-14 pb-8">
        <h1 className="text-4xl font-bold text-ink-900">Help Center</h1>
        <p className="mt-3 max-w-xl text-ink-800/70">Find answers, or reach a real person.</p>
      </section>

      <section className="container-page pb-10 flex flex-wrap gap-2">
        {categories.map((c) => (
          <span key={c} className="rounded-full bg-white border border-sand-100 px-3 py-1.5 text-xs font-medium text-ink-800/80">
            {c}
          </span>
        ))}
      </section>

      <section className="bg-white border-y border-sand-100">
        <div className="container-page py-14 space-y-6 max-w-2xl">
          {faqs.map(([q, a]) => (
            <div key={q}>
              <div className="font-semibold text-ink-900">{q}</div>
              <p className="mt-1.5 text-sm text-ink-800/70">{a}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="container-page py-14">
        <div className="card p-6 max-w-xl">
          <div className="font-semibold text-ink-900">Still need help?</div>
          <p className="mt-2 text-sm text-ink-800/70">
            Sign in and open a support ticket from your dashboard, or use the in-app AI assistant for
            quick questions about fees, KYC, and how SawaPay works.
          </p>
        </div>
      </section>
      <SiteFooter />
    </div>
  );
}
