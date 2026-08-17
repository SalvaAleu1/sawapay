import { requireCurrentUserOrRedirect } from "@/app/actions/auth";
import { prisma } from "@/lib/db";
import { formatAmount } from "@/lib/currency";

const statusColor: Record<string, string> = {
  COMPLETED: "text-brand-700",
  PENDING: "text-amber-600",
  PROCESSING: "text-amber-600",
  FAILED: "text-red-600",
  REVERSED: "text-red-600",
  CANCELLED: "text-ink-800/50",
  CREATED: "text-ink-800/50"
};

export default async function TransactionsPage() {
  const user = await requireCurrentUserOrRedirect();

  const transactions = await prisma.transaction.findMany({
    where: { OR: [{ senderUserId: user.id }, { recipientUserId: user.id }] },
    orderBy: { createdAt: "desc" },
    take: 50
  });

  return (
    <div>
      <h1 className="text-xl font-bold text-ink-900 mb-1">Transactions</h1>
      <p className="text-sm text-ink-800/60 mb-6">Your most recent 50 transactions.</p>

      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-sand-100 text-left text-ink-800/50">
              <th className="p-3 font-medium">Date</th>
              <th className="p-3 font-medium">Type</th>
              <th className="p-3 font-medium">Reference</th>
              <th className="p-3 font-medium">Amount</th>
              <th className="p-3 font-medium">Status</th>
            </tr>
          </thead>
          <tbody>
            {transactions.map((t) => (
              <tr key={t.id} className="border-b border-sand-100 last:border-0">
                <td className="p-3 text-ink-800/70">{t.createdAt.toLocaleString()}</td>
                <td className="p-3 text-ink-900">
                  {t.type.replace("_", " ")}
                  {t.senderUserId === user.id ? " (out)" : " (in)"}
                </td>
                <td className="p-3 font-mono text-xs text-ink-800/60">{t.reference}</td>
                <td className="p-3 font-medium text-ink-900">{formatAmount(t.amount.toString(), t.currencyCode)}</td>
                <td className={`p-3 font-medium ${statusColor[t.status] ?? ""}`}>{t.status}</td>
              </tr>
            ))}
            {transactions.length === 0 && (
              <tr>
                <td colSpan={5} className="p-6 text-center text-ink-800/50">No transactions yet.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
