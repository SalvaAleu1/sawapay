import { requireAdmin } from "@/lib/session";
import { prisma } from "@/lib/db";

export default async function AdminUsersPage() {
  await requireAdmin();

  const users = await prisma.user.findMany({
    where: { email: { not: "revenue@sawapay.internal" } },
    include: { personalAccount: true, businessAccount: true },
    orderBy: { createdAt: "desc" },
    take: 100
  });

  return (
    <div>
      <h1 className="text-xl font-bold mb-1">Users</h1>
      <p className="text-sm text-white/50 mb-6">Most recent 100 users.</p>

      <div className="rounded-xl2 bg-white/5 border border-white/10 overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-white/10 text-left text-white/40">
              <th className="p-3 font-medium">Name</th>
              <th className="p-3 font-medium">Email</th>
              <th className="p-3 font-medium">Type</th>
              <th className="p-3 font-medium">Identifier</th>
              <th className="p-3 font-medium">Status</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className="border-b border-white/5 last:border-0">
                <td className="p-3">{u.fullName}</td>
                <td className="p-3 text-white/60">{u.email}</td>
                <td className="p-3">{u.accountType}</td>
                <td className="p-3 font-mono text-xs text-white/60">
                  {u.personalAccount?.accountNumber ?? u.businessAccount?.merchantCode ?? "—"}
                </td>
                <td className="p-3">{u.status.replace("_", " ")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
