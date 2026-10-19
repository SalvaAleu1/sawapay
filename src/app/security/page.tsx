import type { Metadata } from "next";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";

const measures = [
  ["Transaction approval", "Financial actions use a separate transaction PIN rather than relying only on your sign-in password."],
  ["Two-factor authentication", "You can add an additional sign-in verification step to your account."],
  ["Verification controls", "Identity and business verification are tied to access to financial features."],
  ["Activity records", "Transactions and important account actions are recorded so you can review what happened."],
  ["Payment confirmation", "External payment movements are not treated as successful until the connected payment flow confirms them."],
  ["Abuse protection", "Authentication and developer endpoints include rate limits and lockout controls against repeated attempts."]
];

export const metadata: Metadata = {
  title: "Account Security & Payment Protection",
  description: "Learn about SawaPay account verification, transaction PIN controls, sign-in protections, and payment activity records.",
  alternates: { canonical: "/security" },
  openGraph: {
    title: "Account Security & Payment Protection",
    description: "Learn about SawaPay account verification, transaction PIN controls, sign-in protections, and payment activity records.",
    url: "https://sawapay.ltd/security",
    siteName: "SawaPay",
    type: "website"
  }
};

export default function SecurityPage() {
  return (
    <div>
      <SiteHeader />
      <main>
        <section className="container-page py-16 md:py-20">
          <span className="badge badge-available">Security</span>
          <h1 className="mt-5 max-w-3xl text-4xl font-extrabold tracking-tight text-ink-950 md:text-5xl">Security controls designed around financial actions.</h1>
          <p className="mt-5 max-w-2xl leading-7 text-ink-800/60">SawaPay combines account protection, transaction approval, verification, monitoring and auditable activity to reduce avoidable risk.</p>
        </section>
        <section className="border-y border-black/5 bg-white">
          <div className="container-page grid gap-4 py-14 md:grid-cols-2 lg:grid-cols-3">
            {measures.map(([title,body]) => (
              <article key={title} className="rounded-2xl border border-black/5 p-5">
                <span className="block h-9 w-9 rounded-xl bg-brand-50" />
                <h2 className="mt-4 font-bold text-ink-950">{title}</h2>
                <p className="mt-2 text-sm leading-6 text-ink-800/60">{body}</p>
              </article>
            ))}
          </div>
        </section>
        <section className="container-page py-14 text-center">
          <h2 className="text-2xl font-extrabold text-ink-950">Protect your account from the start.</h2>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-ink-800/60">Use a unique password, enable two-factor authentication, keep your transaction PIN private and review account activity regularly.</p>
          <Link href="/login" className="btn-secondary mt-6">Go to your account</Link>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
