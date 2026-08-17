import SiteHeader from "@/components/SiteHeader";
import SiteFooter from "@/components/SiteFooter";

const measures = [
  ["Ledger-first architecture", "Every balance is derived from an immutable, append-only ledger — never a single mutable number your frontend can influence."],
  ["Dedicated transaction PIN", "A separate 4-digit PIN, hashed and never stored in plaintext, is required for every money movement."],
  ["Idempotent payments", "Every financial API call can be retried safely without ever creating a duplicate transaction."],
  ["Verified provider callbacks", "Payments are only marked successful after a cryptographically verified confirmation from the payment provider."],
  ["Role-based admin access", "Administrators operate under least-privilege roles; every privileged action is written to an audit log."],
  ["Rate limiting & brute-force protection", "Authentication and financial endpoints are rate-limited to slow credential-stuffing and PIN-guessing attempts."]
];

export default function SecurityPage() {
  return (
    <div>
      <SiteHeader />
      <section className="container-page pt-14 pb-10">
        <h1 className="text-4xl font-bold text-ink-900">Security is the architecture, not an afterthought.</h1>
        <p className="mt-3 max-w-2xl text-ink-800/70">
          SawaPay is built to handle real money. That shapes every layer of the platform, from the
          database up.
        </p>
      </section>
      <section className="bg-white border-y border-sand-100">
        <div className="container-page py-14 grid md:grid-cols-2 gap-8">
          {measures.map(([title, body]) => (
            <div key={title}>
              <div className="font-semibold text-ink-900">{title}</div>
              <p className="mt-2 text-sm text-ink-800/70">{body}</p>
            </div>
          ))}
        </div>
      </section>
      <section className="container-page py-14">
        <div className="card p-6 max-w-2xl">
          <div className="font-semibold text-ink-900">Not yet a licensed bank</div>
          <p className="mt-2 text-sm text-ink-800/70">
            SawaPay does not claim banking licenses or regulatory approvals it has not actually
            obtained. As SawaPay secures licensing and partnerships in each market, this page will
            be updated to reflect that status accurately.
          </p>
        </div>
      </section>
      <SiteFooter />
    </div>
  );
}
