import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";

const features = [
  "Get a unique SawaPay account number after KYC",
  "Add money via mobile money and supported bank channels",
  "Send money instantly to any SawaPay account number",
  "Pay merchants using their merchant code or QR",
  "Exchange between supported East African currencies",
  "Withdraw to mobile money, bank, or an authorized vendor",
  "Full transaction history with downloadable receipts",
  "A dedicated 4-digit transaction PIN for every payment"
];

export default function PersonalPage() {
  return (
    <div>
      <SiteHeader />
      <section className="container-page pt-14 pb-16">
        <span className="badge badge-available">Personal</span>
        <h1 className="mt-4 text-4xl font-bold text-ink-900">A simple wallet for everyday money.</h1>
        <p className="mt-4 max-w-xl text-ink-800/70">
          Open a personal SawaPay account, complete verification, and get your own account number —
          the easiest way to send and receive money in South Sudan.
        </p>
        <div className="mt-7 flex gap-3">
          <Link href="/register?type=personal" className="btn-primary">Create Personal Account</Link>
          <Link href="/pricing" className="btn-secondary">See pricing</Link>
        </div>
      </section>

      <section className="bg-white border-y border-sand-100">
        <div className="container-page py-14 grid md:grid-cols-2 gap-x-10 gap-y-4">
          {features.map((f) => (
            <div key={f} className="flex items-start gap-3 text-sm text-ink-800/85">
              <span className="mt-1 h-1.5 w-1.5 rounded-full bg-brand-500 shrink-0" />
              {f}
            </div>
          ))}
        </div>
      </section>

      <section className="container-page py-14">
        <div className="card p-6 max-w-xl">
          <div className="font-semibold text-ink-900">Daily limit</div>
          <p className="mt-2 text-sm text-ink-800/70">
            Personal accounts have a $10,000 (or currency-equivalent) daily spending and withdrawal
            limit, enforced automatically by SawaPay's backend — not just shown in the app.
          </p>
        </div>
      </section>
      <SiteFooter />
    </div>
  );
}
