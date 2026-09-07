import { requireAdmin } from "@/lib/session";
import { prisma } from "@/lib/db";
import { PricingRuleForm, PricingToggle } from "./PricingControls";

export default async function AdminPricingPage() {
  await requireAdmin(["SUPER_ADMIN"]);
  const [rules, quotes] = await Promise.all([
    prisma.pricingRule.findMany({ orderBy: [{ operation: "asc" }, { priority: "desc" }, { createdAt: "desc" }] }),
    prisma.pricingQuote.findMany({ orderBy: { createdAt: "desc" }, take: 20 })
  ]);

  return (
    <div className="space-y-6">
      <div><h1 className="text-xl font-bold">Dynamic Pricing</h1><p className="mt-1 text-sm text-white/50">Cost-based fees with risk-adjusted margin and hard customer-price guardrails.</p></div>
      <PricingRuleForm />
      <section className="rounded-xl2 border border-white/10 bg-white/5 overflow-x-auto">
        <table className="w-full text-sm"><thead><tr className="border-b border-white/10 text-left text-white/40">
          <th className="p-3">Rule</th><th className="p-3">Costs</th><th className="p-3">Guardrail</th><th className="p-3">Mode</th><th className="p-3">State</th>
        </tr></thead><tbody>{rules.map((r)=><tr key={r.id} className="border-b border-white/5">
          <td className="p-3"><div>{r.name}</div><div className="text-xs text-white/40">{r.operation} · priority {r.priority}</div></td>
          <td className="p-3 text-xs text-white/60">network {r.networkCostBps} bps · ops {r.operationalCostBps} bps · risk max {r.riskBufferMaxBps} bps · margin {r.marginBps} bps</td>
          <td className="p-3 text-xs">{r.minimumEffectiveBps}–{r.maximumEffectiveBps} bps</td>
          <td className="p-3 text-xs">{r.chargeMode}</td>
          <td className="p-3"><PricingToggle id={r.id} active={r.isActive} /></td>
        </tr>)}</tbody></table>
      </section>
      <section><h2 className="font-semibold">Recent quotes</h2><div className="mt-3 space-y-2">{quotes.map((q)=><div key={q.id} className="rounded-lg border border-white/10 p-3 text-sm"><div className="flex justify-between"><span>{q.operation} · {q.currencyCode} {q.amount.toString()}</span><span className="font-semibold">fee {q.feeAmount.toString()} · {q.effectiveFeeBps} bps</span></div><div className="mt-1 text-xs text-white/40">provider {q.providerCost.toString()} · network {q.networkCost.toString()} · ops {q.operationalCost.toString()} · risk {q.riskCost.toString()} · margin {q.marginAmount.toString()}</div></div>)}{quotes.length===0&&<p className="text-sm text-white/40">No pricing quotes yet.</p>}</div></section>
    </div>
  );
}
