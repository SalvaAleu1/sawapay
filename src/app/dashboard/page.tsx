import Link from "next/link";
import { requireCurrentUserOrRedirect } from "@/app/actions/auth";
import { prisma } from "@/lib/db";
import { getWalletBalances } from "@/lib/ledger";
import { formatAmount } from "@/lib/currency";

const kycStatusLabel: Record<string, string> = {
  NOT_STARTED: "Not started",
  PENDING: "Pending review",
  UNDER_REVIEW: "Under review",
  APPROVED: "Verified",
  REJECTED: "Rejected",
  REQUIRES_MORE_INFO: "Needs more info",
  SUSPENDED: "Suspended"
};

export default async function DashboardPage() {
  const user = await requireCurrentUserOrRedirect();
  const [personalAccount, balances, latestKyc] = await Promise.all([
    prisma.personalAccount.findUnique({ where: { userId: user.id } }),
    getWalletBalances(user.id),
    prisma.kycSubmission.findFirst({ where: { userId: user.id }, orderBy: { submittedAt: "desc" } })
  ]);

  const kycStatus = latestKyc?.status ?? "NOT_STARTED";

  return (
    <div className="space-y-8">
      <section className="card p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="text-sm text-ink-800/60">Welcome back</div>
            <div className="text-xl font-bold text-ink-900">{user.fullName}</div>
          </div>
          <div className="text-right">
            <div className="text-sm text-ink-800/60">Account number</div>
            <div className="font-mono font-semibold text-ink-900">
              {personalAccount?.accountNumber ?? "Pending KYC approval"}
            </div>
          </div>
        </div>

        {kycStatus !== "APPROVED" && (
          <div className="mt-4 rounded-lg bg-brand-50 border border-brand-200 p-3 text-sm text-brand-900 flex items-center justify-between">
            <span>KYC status: <strong>{kycStatusLabel[kycStatus]}</strong>. Full features unlock after verification.</span>
            <Link href="/dashboard/kyc" className="font-semibold underline">Complete KYC</Link>
          </div>
        )}
      </section>

      <section>
        <h2 className="text-lg font-semibold text-ink-900 mb-3">Balances</h2>
        {balances.length === 0 ? (
          <div className="card p-6 text-sm text-ink-800/60">
            No balances yet. Add money to get started.
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-4">
            {balances.map((b) => (
              <div key={b.id} className="card p-5">
                <div className="text-xs text-ink-800/50">{b.currency.name}</div>
                <div className="mt-1 text-2xl font-bold text-ink-900">
                  {formatAmount(b.balance.toString(), b.currencyCode)}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="grid sm:grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { href: "/dashboard/send", label: "Send Money" },
          { href: "/dashboard/receive", label: "Receive" },
          { href: "/dashboard/deposit", label: "Add Money" },
          { href: "/dashboard/pay", label: "Pay Merchant" }
        ].map((action) => (
          <Link key={action.href} href={action.href} className="card p-4 text-center font-semibold text-ink-900 hover:border-brand-400">
            {action.label}
          </Link>
        ))}
      </section>
    </div>
  );
}
