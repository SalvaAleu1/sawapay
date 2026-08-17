import { requireAdmin } from "@/lib/session";
import { prisma } from "@/lib/db";

export default async function AdminAuditLogPage() {
  await requireAdmin();

  const logs = await prisma.auditLog.findMany({
    orderBy: { createdAt: "desc" },
    take: 100,
    include: { adminUser: true }
  });

  return (
    <div>
      <h1 className="text-xl font-bold mb-1">Audit Log</h1>
      <p className="text-sm text-white/50 mb-6">Most recent 100 events. Never editable or deletable.</p>

      <div className="rounded-xl2 bg-white/5 border border-white/10 overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-white/10 text-left text-white/40">
              <th className="p-3 font-medium">Date</th>
              <th className="p-3 font-medium">Actor</th>
              <th className="p-3 font-medium">Action</th>
              <th className="p-3 font-medium">Target</th>
            </tr>
          </thead>
          <tbody>
            {logs.map((l) => (
              <tr key={l.id} className="border-b border-white/5 last:border-0">
                <td className="p-3 text-white/50">{l.createdAt.toLocaleString()}</td>
                <td className="p-3">{l.adminUser?.fullName ?? l.actorType}</td>
                <td className="p-3 font-mono text-xs">{l.action}</td>
                <td className="p-3 text-white/50 text-xs">{l.targetType ? `${l.targetType}:${l.targetId}` : "—"}</td>
              </tr>
            ))}
            {logs.length === 0 && (
              <tr><td colSpan={4} className="p-6 text-center text-white/40">No events yet.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
