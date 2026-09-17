import Link from "next/link";
import { requireCurrentUserOrRedirect } from "@/app/actions/auth";
import { prisma } from "@/lib/db";

export default async function CheckoutPage() {
  const user = await requireCurrentUserOrRedirect();
  const business = await prisma.businessAccount.findUniqueOrThrow({ where: { userId: user.id } });

  return (
    <div className="space-y-6">
      <div>
        <Link href="/business/dashboard" className="text-sm font-semibold text-brand-700">← Business dashboard</Link>
        <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-ink-950">Hosted checkout</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-ink-800/55">
          Accept SawaPay payments through a hosted checkout. Eligible card payments are added automatically when a live card-acquiring route is configured for the checkout currency and your business location.
        </p>
      </div>

      <section className="card p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="font-bold text-ink-950">Payment gateway</h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-ink-800/55">
              Create checkout sessions from your server, redirect customers to SawaPay, and receive signed webhook events when payments, refunds or disputes change state.
            </p>
          </div>
          <span className="rounded-full bg-brand-50 px-3 py-1.5 text-xs font-bold text-brand-800">
            {business.kybStatus === "APPROVED" ? "Business verified" : "Verification required"}
          </span>
        </div>
        <div className="mt-5 flex flex-wrap gap-3">
          <Link href="/developers/dashboard" className="btn-primary">Open Developer Platform</Link>
          <Link href="/docs" className="btn-secondary">API documentation</Link>
          <Link href="/business/dashboard/payment-links" className="btn-secondary">Payment links</Link>
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-3">
        {[
          ["SawaPay Wallet", "Customers can pay from their SawaPay balance and authorize with their transaction PIN."],
          ["Debit & credit cards", "When card acquiring is active, customers continue to the acquiring provider's hosted card page. Raw card numbers and CVV are not collected by the SawaPay app."],
          ["Lifecycle controls", "Transactions, idempotent refunds, eligible pre-capture voids, signed webhooks, dispute handling and settlement reconciliation share the same SawaPay ledger."]
        ].map(([title, body]) => (
          <article key={title} className="card p-5">
            <h2 className="font-bold text-ink-950">{title}</h2>
            <p className="mt-2 text-sm leading-6 text-ink-800/55">{body}</p>
          </article>
        ))}
      </section>
    </div>
  );
}
