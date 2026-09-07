import Link from "next/link";
import { requireCurrentUserOrRedirect } from "@/app/actions/auth";
import { getDashboardSnapshot, transactionDirection } from "@/lib/fintech-dashboard";
import { formatAmount } from "@/lib/currency";

const statusLabel: Record<string, string> = {
  COMPLETED: "Completed", PENDING: "Pending", PROCESSING: "Processing",
  FAILED: "Failed", REVERSED: "Reversed", CANCELLED: "Cancelled", CREATED: "Created"
};

export default async function DashboardPage() {
  const user = await requireCurrentUserOrRedirect();
  const { user: profile, balances, transactions, todayTransactionCount } = await getDashboardSnapshot(user.id);
  if (!profile) return null;

  const accountNumber = profile.personalAccount?.accountNumber;
  const displayBalance = balances.find((b) => b.currencyCode === "USD") ?? balances[0];

  return (
    <div className="space-y-6">
      <section className="rounded-2xl bg-brand-900 p-6 text-white shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div>
            <p className="text-sm text-white/60">Total available balance</p>
            <p className="mt-2 text-3xl font-bold tracking-tight">
              {displayBalance ? formatAmount(displayBalance.balance.toString(), displayBalance.currencyCode) : "—"}
            </p>
            <p className="mt-2 text-xs text-white/50">{balances.length} currency balance{balances.length === 1 ? "" : "s"} · {todayTransactionCount} transaction{todayTransactionCount === 1 ? "" : "s"} today</p>
          </div>
          <div className="rounded-xl bg-white/10 px-4 py-3 text-right">
            <p className="text-xs text-white/50">SawaPay account</p>
            <p className="mt-1 font-mono font-semibold">{accountNumber ?? "Pending verification"}</p>
            {accountNumber && <Link href="/dashboard/receive" className="mt-2 inline-block text-xs underline">Receive money</Link>}
          </div>
        </div>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/dashboard/send" className="rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-brand-900">Send money</Link>
          <Link href="/dashboard/deposit" className="rounded-xl border border-white/20 px-4 py-2.5 text-sm font-semibold">Add money</Link>
          <Link href="/dashboard/pay" className="rounded-xl border border-white/20 px-4 py-2.5 text-sm font-semibold">Pay a business</Link>
        </div>
      </section>

      {profile.status !== "ACTIVE" && (
        <section className="card border-brand-200 bg-brand-50 p-5">
          <p className="font-semibold text-brand-900">Complete verification to unlock SawaPay</p>
          <p className="mt-1 text-sm text-brand-900/70">Your account is currently {profile.status.toLowerCase().replaceAll("_", " ")}. KYC approval unlocks money movement and your permanent account number.</p>
          <Link href="/dashboard/kyc" className="mt-3 inline-block text-sm font-semibold text-brand-800 underline">Open verification</Link>
        </section>
      )}

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[{ href: "/dashboard/send", title: "Send", text: "Transfer to an account number" }, { href: "/dashboard/receive", title: "Receive", text: "Share your account details" }, { href: "/dashboard/deposit", title: "Add money", text: "Fund through a supported channel" }, { href: "/dashboard/withdraw", title: "Withdraw", text: "Move funds to an external destination" }].map((item) => (
          <Link key={item.href} href={item.href} className="card p-5 transition hover:-translate-y-0.5 hover:border-brand-300">
            <p className="font-semibold text-ink-900">{item.title}</p>
            <p className="mt-1 text-sm leading-5 text-ink-800/60">{item.text}</p>
          </Link>
        ))}
      </section>

      <section className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <div className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-sand-100 p-5">
            <div><h2 className="font-semibold text-ink-900">Recent activity</h2><p className="text-xs text-ink-800/50">Your latest money movement</p></div>
            <Link href="/dashboard/transactions" className="text-sm font-semibold text-brand-700">View all</Link>
          </div>
          <div>
            {transactions.map((tx) => {
              const incoming = transactionDirection(user.id, tx.senderUserId) === "in";
              return <div key={tx.id} className="flex items-center justify-between gap-4 border-b border-sand-100 p-4 last:border-0">
                <div className="min-w-0"><p className="truncate text-sm font-medium text-ink-900">{tx.description || tx.type.replaceAll("_", " ")}</p><p className="mt-1 text-xs text-ink-800/50">{tx.reference} · {tx.createdAt.toLocaleDateString()}</p></div>
                <div className="text-right"><p className={`font-semibold ${incoming ? "text-brand-700" : "text-ink-900"}`}>{incoming ? "+" : "−"}{formatAmount(tx.amount.toString(), tx.currencyCode)}</p><p className="text-xs text-ink-800/50">{statusLabel[tx.status] ?? tx.status}</p></div>
              </div>;
            })}
            {transactions.length === 0 && <p className="p-8 text-center text-sm text-ink-800/50">No transactions yet.</p>}
          </div>
        </div>

        <div className="space-y-4">
          <div className="card p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-ink-900">Your balances</h2>
              <Link href="/dashboard/exchange" className="text-xs font-semibold text-brand-700">Exchange</Link>
            </div>
            <div className="mt-4 space-y-4">
              {balances.map((b) => (
                <div key={b.id} className="border-b border-sand-100 pb-3 last:border-0 last:pb-0">
                  <div className="flex justify-between">
                    <span className="text-sm font-medium text-ink-800">{b.currencyCode}</span>
                    <span className="text-sm font-semibold text-ink-900">{formatAmount(b.balance.toString(), b.currencyCode)}</span>
                  </div>
                  {(b.pendingBalance.gt(0) || b.reservedBalance.gt(0)) && (
                    <div className="mt-1 flex justify-between text-xs text-ink-800/45">
                      <span>{b.pendingBalance.gt(0) ? `Pending ${formatAmount(b.pendingBalance.toString(), b.currencyCode)}` : ""}</span>
                      <span>{b.reservedBalance.gt(0) ? `Reserved ${formatAmount(b.reservedBalance.toString(), b.currencyCode)}` : ""}</span>
                    </div>
                  )}
                </div>
              ))}
              {balances.length === 0 && <p className="text-sm text-ink-800/50">No funded balances.</p>}
            </div>
          </div>
          <div className="card p-5"><h2 className="font-semibold text-ink-900">Security</h2><p className="mt-1 text-sm text-ink-800/60">Keep your account protected.</p><div className="mt-4 flex items-center justify-between"><span className="text-sm">Two-factor authentication</span><span className="text-xs font-semibold">{profile.twoFactorEnabled ? "Enabled" : "Not enabled"}</span></div><Link href="/dashboard/settings" className="mt-4 inline-block text-sm font-semibold text-brand-700">Security settings →</Link></div>
        </div>
      </section>
    </div>
  );
}
