import Link from "next/link";
import { requireCurrentUserOrRedirect } from "@/app/actions/auth";
import { prisma } from "@/lib/db";
import { formatAmount } from "@/lib/currency";

const statusClass: Record<string, string> = { COMPLETED: "text-brand-700", PENDING: "text-amber-600", PROCESSING: "text-amber-600", FAILED: "text-red-600", REVERSED: "text-red-600", CANCELLED: "text-ink-800/50", CREATED: "text-ink-800/50" };

export default async function TransactionsPage() {
  const user = await requireCurrentUserOrRedirect();
  const transactions = await prisma.transaction.findMany({ where: { OR: [{ senderUserId: user.id }, { recipientUserId: user.id }] }, include: { currency: true }, orderBy: { createdAt: "desc" }, take: 100 });
  return <div className="space-y-5">
    <div className="flex flex-wrap items-end justify-between gap-3"><div><h1 className="text-2xl font-bold text-ink-900">Transactions</h1><p className="mt-1 text-sm text-ink-800/60">A complete view of your latest money movement.</p></div><Link href="/dashboard" className="text-sm font-semibold text-brand-700">← Dashboard</Link></div>
    <div className="grid gap-4 sm:grid-cols-3"><div className="card p-4"><p className="text-xs text-ink-800/50">Total shown</p><p className="mt-1 text-xl font-bold">{transactions.length}</p></div><div className="card p-4"><p className="text-xs text-ink-800/50">Completed</p><p className="mt-1 text-xl font-bold">{transactions.filter((t) => t.status === "COMPLETED").length}</p></div><div className="card p-4"><p className="text-xs text-ink-800/50">Pending / processing</p><p className="mt-1 text-xl font-bold">{transactions.filter((t) => t.status === "PENDING" || t.status === "PROCESSING").length}</p></div></div>
    <div className="card overflow-hidden"><div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b border-sand-100 text-left text-ink-800/50"><th className="p-4 font-medium">Transaction</th><th className="p-4 font-medium">Reference</th><th className="p-4 font-medium">Amount</th><th className="p-4 font-medium">Status</th><th className="p-4" /></tr></thead><tbody>{transactions.map((t) => { const incoming = t.recipientUserId === user.id && t.senderUserId !== user.id; return <tr key={t.id} className="border-b border-sand-100 last:border-0"><td className="p-4"><p className="font-medium text-ink-900">{t.description || t.type.replaceAll("_", " ")}</p><p className="mt-1 text-xs text-ink-800/50">{t.createdAt.toLocaleString()}</p></td><td className="p-4 font-mono text-xs text-ink-800/60">{t.reference}</td><td className={`p-4 font-semibold ${incoming ? "text-brand-700" : "text-ink-900"}`}>{incoming ? "+" : "−"}{formatAmount(t.amount.toString(), t.currencyCode)}</td><td className={`p-4 font-medium ${statusClass[t.status] ?? ""}`}>{t.status}</td><td className="p-4 text-right"><Link href={`/dashboard/transactions/${t.id}`} className="font-semibold text-brand-700">Details</Link></td></tr>; })}{transactions.length === 0 && <tr><td colSpan={5} className="p-10 text-center text-ink-800/50">No transactions yet.</td></tr>}</tbody></table></div></div>
  </div>;
}
