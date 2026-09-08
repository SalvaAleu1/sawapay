import Link from "next/link";
import { requireCurrentUserOrRedirect } from "@/app/actions/auth";
import { prisma } from "@/lib/db";
import { SUPPORTED_CURRENCIES } from "@/lib/currency";
import ExchangeForm from "./ExchangeForm";

export default async function ExchangePage(){
  await requireCurrentUserOrRedirect();
  const rates=await prisma.exchangeRate.findMany({where:{isActive:true},orderBy:[{baseCurrencyCode:"asc"},{quoteCurrencyCode:"asc"}]});
  const currencies=SUPPORTED_CURRENCIES.map(currency=>currency.code);
  return <div className="space-y-6">
    <div><h1 className="text-2xl font-bold text-ink-900">Currency exchange</h1><p className="mt-1 text-sm text-ink-800/60">Convert between supported wallet currencies and review current exchange information.</p></div>
    <ExchangeForm currencies={currencies}/>
    <section className="card overflow-hidden">
      <div className="border-b border-sand-100 p-5"><h2 className="font-semibold text-ink-900">Exchange rates</h2></div>
      <div className="divide-y divide-sand-100">
        {rates.map(rate=><div key={rate.id} className="flex items-center justify-between gap-4 p-4"><div><p className="font-medium text-ink-900">{rate.baseCurrencyCode} → {rate.quoteCurrencyCode}</p><p className="text-xs text-ink-800/50">Updated {rate.createdAt.toLocaleString()}</p></div><div className="text-right"><p className="font-semibold text-ink-900">Buy {rate.buyRate.toString()}</p><p className="text-xs text-ink-800/50">Sell {rate.sellRate.toString()}</p></div></div>)}
        {rates.length===0&&<p className="p-8 text-center text-sm text-ink-800/50">Exchange is not available for the selected currencies right now.</p>}
      </div>
    </section>
    <Link href="/dashboard" className="inline-block text-sm font-semibold text-brand-700">← Back to dashboard</Link>
  </div>;
}
