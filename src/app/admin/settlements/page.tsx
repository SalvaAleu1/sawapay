import Link from "next/link";
import { requireAdmin } from "@/lib/session";
import { prisma } from "@/lib/db";
import {
  SettlementAccountForm,
  BankReconcileForm,
  BatchForm,
  BatchSubmit,
  SettleItem
} from "./SettlementControls";

export default async function SettlementsPage() {
  await requireAdmin(["SUPER_ADMIN","SUPPORT_ADMIN"]);
  const [accounts, funding, batches, reconciliations] = await Promise.all([
    prisma.bankSettlementAccount.findMany({ orderBy: { createdAt: "desc" } }),
    prisma.bankFundingInstruction.findMany({
      where: { status: { in: ["PENDING","MATCHED"] } },
      include: { transaction: true, settlementAccount: true },
      orderBy: { createdAt: "desc" },
      take: 30
    }),
    prisma.settlementBatch.findMany({
      include: { items: { include: { transaction: true } }, bankSettlementAccount: true },
      orderBy: { createdAt: "desc" },
      take: 20
    }),
    prisma.reconciliationRecord.findMany({ orderBy: { createdAt: "desc" }, take: 30 })
  ]);

  return <div className="space-y-7">
    <div><h1 className="text-xl font-bold">Bank Payments & Settlement</h1><p className="mt-1 text-sm text-white/50">Encrypted bank funding, payout batching and reconciliation. Normal screens expose masked account values only.</p></div>
    <SettlementAccountForm/>
    <BankReconcileForm/>
    <BatchForm accounts={accounts.filter(a=>a.isActive).map(a=>({id:a.id,label:`${a.bankName} · ${a.accountNumberMasked} · ${a.currencyCode}/${a.countryCode}`,currencyCode:a.currencyCode}))}/>

    <section>
      <h2 className="font-semibold">Funding instructions awaiting settlement</h2>
      <div className="mt-3 space-y-2">{funding.map(f=><div key={f.id} className="rounded-lg border border-white/10 p-3 text-sm"><div className="flex justify-between gap-3"><span className="font-mono">{f.reference}</span><span>{f.status}</span></div><div className="mt-1 text-xs text-white/40">{f.currencyCode} {f.expectedAmount.toString()} · {f.settlementAccount.bankName} {f.settlementAccount.accountNumberMasked} · expires {f.expiresAt.toLocaleString()}</div></div>)}{funding.length===0&&<p className="text-sm text-white/40">No pending bank funding instructions.</p>}</div>
    </section>

    <section>
      <h2 className="font-semibold">Payout settlement batches</h2>
      <div className="mt-3 space-y-4">{batches.map(b=><div key={b.id} className="rounded-xl border border-white/10 p-4">
        <div className="flex flex-wrap justify-between gap-3"><div><div className="font-semibold">{b.reference}</div><div className="text-xs text-white/40">{b.currencyCode} {b.totalAmount.toString()} · {b.itemCount} items · {b.bankSettlementAccount.bankName}</div></div><div className="flex gap-2 items-start"><span className="text-sm">{b.status}</span>{b.status==="READY"&&<BatchSubmit batchId={b.id}/>}<Link href={`/api/admin/settlements/${b.id}/export`} className="rounded border border-white/20 px-2 py-1 text-xs">CSV export</Link></div></div>
        <div className="mt-3 space-y-2">{b.items.map(i=><div key={i.id} className="border-t border-white/5 pt-2 text-xs"><div className="flex flex-wrap justify-between gap-2"><span>{i.beneficiaryName} · {i.bankName} · {i.accountNumberMasked} · {i.amount.toString()} {b.currencyCode}</span><span>{i.status}</span></div>{i.status==="SUBMITTED"&&<div className="mt-2"><SettleItem itemId={i.id}/></div>}</div>)}</div>
      </div>)}{batches.length===0&&<p className="text-sm text-white/40">No settlement batches yet.</p>}</div>
    </section>

    <section>
      <h2 className="font-semibold">Recent reconciliation records</h2>
      <div className="mt-3 space-y-2">{reconciliations.map(r=><div key={r.id} className="rounded-lg border border-white/10 p-3 text-sm"><div className="flex justify-between"><span>{r.source} · {r.externalReference}</span><span>{r.status}</span></div><div className="mt-1 text-xs text-white/40">{r.currencyCode} {r.amount.toString()}</div></div>)}</div>
    </section>
  </div>;
}
