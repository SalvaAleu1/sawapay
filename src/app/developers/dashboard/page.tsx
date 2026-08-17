import Link from "next/link";
import { requireCurrentUserOrRedirect } from "@/app/actions/auth";
import { prisma } from "@/lib/db";
import CreateApplicationForm from "./CreateApplicationForm";

export default async function DeveloperDashboardPage() {
  const user = await requireCurrentUserOrRedirect();
  const developer = await prisma.developer.findUnique({
    where: { userId: user.id },
    include: { applications: { include: { apiKeys: true }, orderBy: { createdAt: "desc" } } }
  });

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-xl font-bold text-ink-900 mb-1">Applications</h1>
        <p className="text-sm text-ink-800/60">Create an application to get sandbox and production API credentials.</p>
      </div>

      <CreateApplicationForm />

      <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-4">
        {developer?.applications.map((app) => (
          <Link key={app.id} href={`/developers/dashboard/applications/${app.id}`} className="card p-5 hover:border-brand-400">
            <div className="font-semibold text-ink-900">{app.name}</div>
            <div className="mt-1 text-xs text-ink-800/50">{app.apiKeys.length} API key(s)</div>
            <div className="mt-3 text-xs text-ink-800/40">Created {app.createdAt.toLocaleDateString()}</div>
          </Link>
        ))}
        {(!developer || developer.applications.length === 0) && (
          <div className="text-sm text-ink-800/50">No applications yet.</div>
        )}
      </div>
    </div>
  );
}
