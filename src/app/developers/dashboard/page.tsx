import Link from "next/link";
import { requireCurrentUserOrRedirect } from "@/app/actions/auth";
import { prisma } from "@/lib/db";
import CreateApplicationForm from "./CreateApplicationForm";

export default async function DeveloperDashboardPage() {
  const user = await requireCurrentUserOrRedirect();
  const developer = await prisma.developer.findUnique({where:{userId:user.id},include:{applications:{include:{apiKeys:true},orderBy:{createdAt:"desc"}}}});
  return (
    <div className="space-y-8">
      <div><p className="text-xs font-extrabold uppercase tracking-[0.14em] text-brand-700">Developer platform</p><h1 className="mt-2 text-2xl font-extrabold tracking-tight text-ink-950">Applications</h1><p className="mt-2 text-sm text-ink-800/55">Create and manage the applications that connect to SawaPay.</p></div>
      <CreateApplicationForm/>
      <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3">
        {developer?.applications.map((app)=>(
          <Link key={app.id} href={`/developers/dashboard/applications/${app.id}`} className="card p-5 transition hover:-translate-y-0.5 hover:border-brand-300">
            <div className="font-bold text-ink-950">{app.name}</div>
            <div className="mt-2 text-xs text-ink-800/45">{app.apiKeys.length} API key{app.apiKeys.length===1?"":"s"}</div>
            <div className="mt-4 text-xs text-ink-800/35">Created {app.createdAt.toLocaleDateString()}</div>
          </Link>
        ))}
        {(!developer||developer.applications.length===0)&&<div className="rounded-2xl border border-dashed border-black/10 p-6 text-sm text-ink-800/45">No applications yet.</div>}
      </div>
    </div>
  );
}
