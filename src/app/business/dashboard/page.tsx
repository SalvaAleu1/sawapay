import Link from "next/link";
import { requireCurrentUserOrRedirect } from "@/app/actions/auth";
import { prisma } from "@/lib/db";
import { getWalletBalances } from "@/lib/ledger";
import { formatAmount } from "@/lib/currency";

export default async function BusinessDashboardPage() {
  const user = await requireCurrentUserOrRedirect();
  const business = await prisma.businessAccount.findUniqueOrThrow({ where: { userId: user.id } });
  const balances = await getWalletBalances(user.id);

  const [todayCount, allTimeCount] = await Promise.all([
    prisma.merchantPayment.count({
      where: { businessAccountId: business.id, createdAt: { gte: new Date(new Date().setHours(0, 0, 0, 0)) } }
    }),
    prisma.merchantPayment.count({ where: { businessAccountId: business.id } })
  ]);

  return (
    <div className="space-y-8">
      <section className="card p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="text-sm text-ink-800/60">Business</div>
            <div className="text-xl font-bold text-ink-900">{business.legalBusinessName}</div>
          </div>
          <div className="text-right">
            <div className="text-sm text-ink-800/60">Merchant code</div>
            <div className="font-mono font-semibold text-ink-900">{business.merchantCode}</div>
          </div>
        </div>
        {business.kybStatus !== "APPROVED" && (
          <div className="mt-4 rounded-lg bg-brand-50 border border-brand-200 p-3 text-sm text-brand-900 flex items-center justify-between">
            <span>Business verification status: <strong>{business.kybStatus.replace("_", " ")}</strong></span>
            <Link href="/business/dashboard/kyb" className="font-semibold underline">Complete verification</Link>
          </div>
        )}
      </section>

      <section className="grid sm:grid-cols-2 md:grid-cols-4 gap-4">
        <div className="card p-5">
          <div className="text-xs text-ink-800/50">Payments today</div>
          <div className="mt-1 text-2xl font-bold text-ink-900">{todayCount}</div>
        </div>
        <div className="card p-5">
          <div className="text-xs text-ink-800/50">Payments all time</div>
          <div className="mt-1 text-2xl font-bold text-ink-900">{allTimeCount}</div>
        </div>
      </section>

      <section>
        <h2 className="text-lg font-semibold text-ink-900 mb-3">Balances</h2>
        {balances.length === 0 ? (
          <div className="card p-6 text-sm text-ink-800/60">No balances yet.</div>
        ) : (
          <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-4">
            {balances.map((b) => (
              <div key={b.id} className="card p-5">
                <div className="text-xs text-ink-800/50">{b.currency.name}</div>
                <div className="mt-1 text-2xl font-bold text-ink-900">{formatAmount(b.balance.toString(), b.currencyCode)}</div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
