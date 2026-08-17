import { requireAdmin } from "@/lib/session";
import { prisma } from "@/lib/db";
import { SUPPORTED_CURRENCIES } from "@/lib/currency";
import ExchangeRateForm from "./ExchangeRateForm";

export default async function AdminExchangeRatesPage() {
  await requireAdmin(["SUPER_ADMIN"]);

  const rates = await prisma.exchangeRate.findMany({
    where: { isActive: true },
    include: { setByAdmin: true },
    orderBy: { createdAt: "desc" }
  });

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-xl font-bold mb-1">Exchange Rates</h1>
        <p className="text-sm text-white/50">
          Every change here is versioned and audited — old rates are deactivated, never overwritten.
        </p>
      </div>

      <ExchangeRateForm currencies={SUPPORTED_CURRENCIES.map((c) => c.code)} />

      <div className="rounded-xl2 bg-white/5 border border-white/10 overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-white/10 text-left text-white/40">
              <th className="p-3 font-medium">Pair</th>
              <th className="p-3 font-medium">Buy rate</th>
              <th className="p-3 font-medium">Sell rate</th>
              <th className="p-3 font-medium">Set by</th>
              <th className="p-3 font-medium">Date</th>
            </tr>
          </thead>
          <tbody>
            {rates.map((r) => (
              <tr key={r.id} className="border-b border-white/5 last:border-0">
                <td className="p-3 font-mono">{r.baseCurrencyCode}/{r.quoteCurrencyCode}</td>
                <td className="p-3">{r.buyRate.toString()}</td>
                <td className="p-3">{r.sellRate.toString()}</td>
                <td className="p-3 text-white/60">{r.setByAdmin.fullName}</td>
                <td className="p-3 text-white/40">{r.createdAt.toLocaleString()}</td>
              </tr>
            ))}
            {rates.length === 0 && (
              <tr><td colSpan={5} className="p-6 text-center text-white/40">No active rates yet.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
