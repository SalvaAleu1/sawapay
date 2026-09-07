import { requireAdmin } from "@/lib/session";
import { prisma } from "@/lib/db";
import { RiskRuleForm, RiskToggle } from "./RiskControls";

export default async function AdminRiskPage(){
  await requireAdmin(["SUPER_ADMIN","COMPLIANCE_ADMIN"]);
  const [rules,decisions]=await Promise.all([
    prisma.riskRule.findMany({orderBy:[{priority:"desc"},{createdAt:"asc"}]}),
    prisma.riskDecision.findMany({include:{user:true},orderBy:{createdAt:"desc"},take:25})
  ]);
  return <div className="space-y-6">
    <div><h1 className="text-xl font-bold">Risk & Fraud Engine</h1><p className="mt-1 text-sm text-white/50">Velocity, amount and compliance controls evaluated before money moves.</p></div>
    <RiskRuleForm/>
    <section className="rounded-xl2 border border-white/10 bg-white/5 overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b border-white/10 text-left text-white/40"><th className="p-3">Rule</th><th className="p-3">Metric</th><th className="p-3">Threshold</th><th className="p-3">Action</th><th className="p-3">State</th></tr></thead><tbody>{rules.map(r=><tr key={r.id} className="border-b border-white/5"><td className="p-3">{r.name}<div className="text-xs text-white/40">{r.key}</div></td><td className="p-3 text-xs">{r.metric}</td><td className="p-3">{r.threshold.toString()}</td><td className="p-3">{r.action} · +{r.scoreImpact}</td><td className="p-3"><RiskToggle id={r.id} active={r.isActive}/></td></tr>)}</tbody></table></section>
    <section><h2 className="font-semibold">Recent decisions</h2><div className="mt-3 space-y-2">{decisions.map(d=><div key={d.id} className="rounded-lg border border-white/10 p-3 text-sm"><div className="flex justify-between gap-3"><span>{d.user.email} · {d.operation}</span><span className="font-semibold">{d.action} · score {d.score}</span></div><div className="mt-1 text-xs text-white/40">USD {d.amountUsd.toString()} · {d.createdAt.toLocaleString()}</div></div>)}{decisions.length===0&&<p className="text-sm text-white/40">No risk decisions yet.</p>}</div></section>
  </div>;
}
