import Link from "next/link";
import { requireCurrentUserOrRedirect } from "@/app/actions/auth";
import { prisma } from "@/lib/db";
import { SUPPORTED_CURRENCIES, formatAmount } from "@/lib/currency";

export default async function ExchangePage() {
  await requireCurrentUserOrRedirect();
  const rates = await prisma.exchangeRate.findMany({
    where: { isActive: true },
    include: { baseCurrency: true, quoteCurrency: true },
    orderBy: [{ baseCurrencyCode: "asc" }, { quoteCurrencyCode: "asc" }]
  });

  return (
    <div className="space-y-6">
      <div><h1 className="text-2xl font-bold text-ink-900">Currency exchange</h1><p className="mt-1 text-sm text-ink-800/60">Review the SawaPay rate board before exchanging funds. Rates are controlled by SawaPay and may change.</p></div>
      <section className="card p-6">
        <div className="grid gap-4 md:grid-cols-3">
          <div><p className="text-xs uppercase tracking-wide text-ink-800/50">From</p><select className="mt-2 w-full rounded-xl border border-sand-200 bg-white px-3 py-3" defaultValue="SSP"><option value="SSP">SSP</option><option value="UGX">UGX</option><option value="KES">KES</option><option value="TZS">TZS</option><option value="RWF">RWF</option><option value="USD">USD</option></select></div>
          <div><p className="text-xs uppercase tracking-wide text-ink-800/50">To</p><select className="mt-2 w-full rounded-xl border border-sand-200 bg-white px-3 py-3" defaultValue="USD"><option value="USD">USD</option><option value="SSP">SSP</option><option value="UGX">UGX</option><option value="KES">KES</option><option value="TZS">TZS</option></select></div>
          <div><p className="text-xs uppercase tracking-wide text-ink-800/50">Amount</p><input className="mt-2 w-full rounded-xl border border-sand-200 px-3 py-3" inputMode="decimal" placeholder="0.00" /></div>
        </div>
        <div className="mt-5 rounded-xl bg-brand-50 p-4 text-sm text-brand-900"><strong>Important:</strong> live conversion is enabled only when an active rate exists for the selected pair. This screen never invents a rate.</div>
      </section>

      <section className="card overflow-hidden"><div className="border-b border-sand-100 p-5"><h2 className="font-semibold text-ink-900">Current rate board</h2></div><div className="divide-y divide-sand-100">{rates.map((rate) => <div key={rate.id} className="flex items-center justify-between gap-4 p-4"><div><p className="font-medium text-ink-900">{rate.baseCurrencyCode} → {rate.quoteCurrencyCode}</p><p className="text-xs text-ink-800/50">1 {rate.baseCurrencyCode} · updated {rate.createdAt.toLocaleString()}</p></div><div className="text-right"><p className="font-semibold text-ink-900">Buy {rate.buyRate.toString()}</p><p className="text-xs text-ink-800/50">Sell {rate.sellRate.toString()}</p></div></div>)}{rates.length === 0 && <p className="p-8 text-center text-sm text-ink-800/50">No exchange rates have been published yet.</p>}</div></section>
      <Link href="/dashboard" className="inline-block text-sm font-semibold text-brand-700">← Back to dashboard</Link>
      <p className="text-xs text-ink-800/45">Supported currencies: {SUPPORTED_CURRENCIES.map((c) => c.code).join(", ")}. Display formatting is informational; the server remains authoritative for all money movement.</p>
    </div>
  );
}
