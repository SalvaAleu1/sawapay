import { requireAdmin } from "@/lib/session";
import { prisma } from "@/lib/db";
import { RouteForm, HealthForm } from "./RouteControls";
import { listProviderStatuses } from "@/lib/providers/registry";

export default async function AdminRoutesPage(){
  await requireAdmin(["SUPER_ADMIN"]);
  const [configs,routes,decisions]=await Promise.all([
    prisma.paymentProviderConfig.findMany({orderBy:{key:"asc"}}),
    prisma.paymentRoute.findMany({include:{providerConfig:true},orderBy:[{flow:"asc"},{priority:"desc"}]}),
    prisma.routingDecision.findMany({orderBy:{createdAt:"desc"},take:20})
  ]);
  const runtime=new Map(listProviderStatuses().map(s=>[s.key,s]));
  return <div className="space-y-6">
    <div><h1 className="text-xl font-bold">Payment Routing</h1><p className="mt-1 text-sm text-white/50">Eligible rails are ranked by availability, priority, success rate, health, cost and latency.</p></div>
    <RouteForm providers={configs.map(c=>c.key)}/>
    <section className="rounded-xl2 border border-white/10 bg-white/5 overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b border-white/10 text-left text-white/40"><th className="p-3">Provider</th><th className="p-3">Flow</th><th className="p-3">Scope</th><th className="p-3">Cost/quality</th><th className="p-3">Health</th></tr></thead><tbody>{routes.map(r=>{const live=runtime.get(r.providerConfig.key);return <tr key={r.id} className="border-b border-white/5"><td className="p-3">{r.providerConfig.displayName}<div className="text-xs text-white/40">runtime {live?.state??"NO_ADAPTER"} · DB {r.providerConfig.status}</div></td><td className="p-3">{r.flow}</td><td className="p-3 text-xs">{r.currencyCode} · {r.countryCode??"all countries"}</td><td className="p-3 text-xs">{r.providerCostBps} bps + {r.providerCostFlat.toString()} · success {r.successRateBps} · latency {r.averageLatencyMs??"?"}ms</td><td className="p-3"><HealthForm id={r.id} health={r.health}/></td></tr>})}{routes.length===0&&<tr><td colSpan={5} className="p-8 text-center text-white/40">No routes configured. External rails will fail closed.</td></tr>}</tbody></table></section>
    <section><h2 className="font-semibold">Recent routing decisions</h2><div className="mt-3 space-y-2">{decisions.map(d=><div key={d.id} className="rounded-lg border border-white/10 p-3 text-sm"><div className="flex justify-between"><span>{d.providerKey} · {d.flow}</span><span>score {d.score}</span></div><div className="mt-1 text-xs text-white/40">{d.reason}</div></div>)}{decisions.length===0&&<p className="text-sm text-white/40">No routing decisions yet.</p>}</div></section>
  </div>;
}
