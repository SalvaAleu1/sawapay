import { requireAdmin } from "@/lib/session";
import { prisma } from "@/lib/db";
import { listProviderStatuses } from "@/lib/providers/registry";

export default async function AdminOverviewPage() {
  await requireAdmin();

  const [totalUsers, verifiedUsers, pendingKyc, businesses, txCount, feesAgg] = await Promise.all([
    prisma.user.count({ where: { email: { not: "revenue@sawapay.internal" } } }),
    prisma.user.count({ where: { status: "ACTIVE", email: { not: "revenue@sawapay.internal" } } }),
    prisma.kycSubmission.count({ where: { status: { in: ["PENDING", "UNDER_REVIEW"] } } }),
    prisma.businessAccount.count(),
    prisma.transaction.count(),
    prisma.transaction.aggregate({ _sum: { feeAmount: true }, where: { status: "COMPLETED" } })
  ]);

  const providers = listProviderStatuses();

  const stats = [
    { label: "Total users", value: totalUsers },
    { label: "Verified users", value: verifiedUsers },
    { label: "Pending KYC", value: pendingKyc },
    { label: "Businesses", value: businesses },
    { label: "Total transactions", value: txCount },
    { label: "Fees collected (raw sum, mixed currency)", value: feesAgg._sum.feeAmount?.toString() ?? "0" }
  ];

  return (
    <div className="space-y-8">
      <h1 className="text-xl font-bold">System Dashboard</h1>
      <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-4">
        {stats.map((s) => (
          <div key={s.label} className="rounded-xl2 bg-white/5 border border-white/10 p-5">
            <div className="text-xs text-white/50">{s.label}</div>
            <div className="mt-1 text-2xl font-bold">{s.value}</div>
          </div>
        ))}
      </div>

      <div>
        <h2 className="text-sm font-semibold text-white/70 mb-3">Payment provider status</h2>
        <div className="grid sm:grid-cols-2 gap-4">
          {providers.map((p) => (
            <div key={p.key} className="rounded-xl2 bg-white/5 border border-white/10 p-4 flex items-center justify-between">
              <span className="text-sm">{p.displayName}</span>
              <span
                className={`badge ${
                  p.state === "LIVE" ? "badge-available" : p.state === "SANDBOX" ? "badge-soon" : "badge-unsupported"
                }`}
              >
                {p.state.replace("_", " ")}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
