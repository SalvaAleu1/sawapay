import { requireCurrentUserOrRedirect } from "@/app/actions/auth";
import { prisma } from "@/lib/db";
import { formatAmount } from "@/lib/currency";

export default async function BusinessTransactionsPage() {
  const user = await requireCurrentUserOrRedirect();
  const business = await prisma.businessAccount.findUniqueOrThrow({ where: { userId: user.id } });

  const payments = await prisma.merchantPayment.findMany({
    where: { businessAccountId: business.id },
    include: { transaction: true },
    orderBy: { createdAt: "desc" },
    take: 50
  });

  return (
    <div>
      <h1 className="text-xl font-bold text-ink-900 mb-1">Transactions</h1>
      <p className="text-sm text-ink-800/60 mb-6">Customer payments received at your merchant code.</p>

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-sand-100 text-left text-ink-800/50">
              <th className="p-3 font-medium">Date</th>
              <th className="p-3 font-medium">Reference</th>
              <th className="p-3 font-medium">Gross</th>
              <th className="p-3 font-medium">Fee</th>
              <th className="p-3 font-medium">Net settlement</th>
              <th className="p-3 font-medium">Status</th>
            </tr>
          </thead>
          <tbody>
            {payments.map((p) => (
              <tr key={p.id} className="border-b border-sand-100 last:border-0">
                <td className="p-3 text-ink-800/70">{p.createdAt.toLocaleString()}</td>
                <td className="p-3 font-mono text-xs text-ink-800/60">{p.transaction.reference}</td>
                <td className="p-3 text-ink-900">{formatAmount(p.transaction.amount.toString(), p.transaction.currencyCode)}</td>
                <td className="p-3 text-ink-800/70">{formatAmount(p.transaction.feeAmount.toString(), p.transaction.currencyCode)}</td>
                <td className="p-3 font-medium text-ink-900">{formatAmount(p.netSettlement.toString(), p.transaction.currencyCode)}</td>
                <td className="p-3 text-brand-700 font-medium">{p.transaction.status}</td>
              </tr>
            ))}
            {payments.length === 0 && (
              <tr><td colSpan={6} className="p-6 text-center text-ink-800/50">No payments yet.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
