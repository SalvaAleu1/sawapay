import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";

const faqs = [
  ["How do I start using SawaPay?", "Create an account, verify your email, then complete the required identity or business verification for the features you want to use."],
  ["Why do I need a transaction PIN?", "It adds a separate approval step for financial actions and is different from your sign-in password."],
  ["Where can I see my transactions?", "Your account dashboard keeps transaction history, status and references together in the Transactions section."],
  ["How do business payments work?", "Verified businesses can use the payment tools available in their Business Dashboard, including links, QR and checkout where supported."],
  ["What if a payment is still pending?", "Open the transaction details first. If the status does not update, contact support from your signed-in account so the team can investigate the reference."]
];

export default function HelpPage() {
  return (
    <div>
      <SiteHeader />
      <main>
        <section className="container-page py-16">
          <span className="badge badge-available">Help center</span>
          <h1 className="mt-5 text-4xl font-extrabold tracking-tight text-ink-950">How can we help?</h1>
          <p className="mt-4 max-w-xl leading-7 text-ink-800/60">Quick answers for accounts, payments, verification and business tools.</p>
        </section>
        <section className="border-y border-black/5 bg-white">
          <div className="container-page grid gap-4 py-14 md:grid-cols-2">
            {faqs.map(([q,a]) => (
              <article key={q} className="rounded-2xl border border-black/5 p-5">
                <h2 className="font-bold text-ink-950">{q}</h2>
                <p className="mt-2 text-sm leading-6 text-ink-800/60">{a}</p>
              </article>
            ))}
          </div>
        </section>
        <section className="container-page py-14">
          <div className="rounded-[1.5rem] bg-ink-950 p-7 text-white md:flex md:items-center md:justify-between">
            <div><h2 className="text-xl font-extrabold">Need account-specific help?</h2><p className="mt-2 text-sm text-white/60">Sign in and open a support request from your dashboard.</p></div>
            <Link href="/login" className="mt-5 inline-flex rounded-xl bg-white px-5 py-3 text-sm font-bold text-ink-950 md:mt-0">Sign in</Link>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
