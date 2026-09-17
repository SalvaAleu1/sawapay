import Link from "next/link";
import { requireCurrentUserOrRedirect } from "@/app/actions/auth";
import { prisma } from "@/lib/db";
import { getWalletBalances } from "@/lib/ledger";
import { formatAmount } from "@/lib/currency";
import { cardSettlementAmounts } from "@/lib/gateway/card/accounting";

export default async function BusinessDashboardPage() {
  const user = await requireCurrentUserOrRedirect();
  const business = await prisma.businessAccount.findUniqueOrThrow({ where: { userId: user.id } });
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);

  const [balances, payments, todayCount] = await Promise.all([
    getWalletBalances(user.id),
    prisma.transaction.findMany({
      where: { merchantAccountId: business.id, type: "MERCHANT_PAYMENT" },
      include: {
        merchantPayment: true,
        pricingQuote: true,
        providerMovement: { select: { providerKey: true } }
      },
      orderBy: { createdAt: "desc" },
      take: 8
    }),
    prisma.transaction.count({
      where: {
        merchantAccountId: business.id,
        type: "MERCHANT_PAYMENT",
        status: "COMPLETED",
        completedAt: { gte: startOfDay }
      }
    })
  ]);

  const recent = payments.map((payment) => {
    let netSettlement = payment.merchantPayment?.netSettlement ?? payment.amount;
    if (payment.providerKind === "CARD" && payment.pricingQuote) {
      netSettlement = cardSettlementAmounts(
        payment.amount,
        payment.pricingQuote.feeAmount,
        payment.pricingQuote.chargeMode
      ).merchantNet;
    }
    return { payment, netSettlement };
  });

  return (
    <div className="space-y-6">
      <section className="rounded-2xl bg-brand-900 p-6 text-white">
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div>
            <p className="text-sm text-white/60">Business account</p>
            <h1 className="mt-1 text-2xl font-bold">{business.tradingName || business.legalBusinessName}</h1>
            <p className="mt-2 text-xs text-white/50">Merchant code · {business.merchantCode ?? "Issued after KYB approval"}</p>
          </div>
          <div className="rounded-xl bg-white/10 px-4 py-3">
            <p className="text-xs text-white/50">Status</p>
            <p className="mt-1 text-sm font-semibold">{business.kybStatus}</p>
          </div>
        </div>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/business/dashboard/payment-links" className="rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-brand-900">Payment links</Link>
          <Link href="/business/dashboard/checkout" className="rounded-xl border border-white/20 px-4 py-2.5 text-sm font-semibold">Checkout</Link>
          <Link href="/business/dashboard/qr" className="rounded-xl border border-white/20 px-4 py-2.5 text-sm font-semibold">QR payments</Link>
        </div>
      </section>

      {business.kybStatus !== "APPROVED" ? (
        <section className="card border-brand-200 bg-brand-50 p-5">
          <p className="font-semibold text-brand-900">Business verification is not complete.</p>
          <p className="mt-1 text-sm text-brand-900/70">Complete KYB and email verification before accepting live customer payments. Your permanent SPM merchant code is allocated only after approval.</p>
          <Link href="/business/dashboard/kyb" className="mt-3 inline-block text-sm font-semibold text-brand-800 underline">Complete KYB</Link>
        </section>
      ) : null}

      <section className="grid gap-4 sm:grid-cols-3">
        <div className="card p-5"><p className="text-xs text-ink-800/50">Payments today</p><p className="mt-1 text-2xl font-bold">{todayCount}</p></div>
        <div className="card p-5"><p className="text-xs text-ink-800/50">Recent payments</p><p className="mt-1 text-2xl font-bold">{payments.length}</p></div>
        <div className="card p-5"><p className="text-xs text-ink-800/50">Currencies</p><p className="mt-1 text-2xl font-bold">{balances.length}</p></div>
      </section>

      <section className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
        <div className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-sand-100 p-5">
            <h2 className="font-semibold text-ink-900">Customer payments</h2>
            <Link href="/business/dashboard/transactions" className="text-sm font-semibold text-brand-700">View all</Link>
          </div>
          {recent.map(({ payment, netSettlement }) => (
            <div key={payment.id} className="flex justify-between gap-4 border-b border-sand-100 p-4 last:border-0">
              <div>
                <p className="text-sm font-medium text-ink-900">{payment.providerKind === "CARD" ? "Card payment" : "SawaPay payment"}</p>
                <p className="mt-1 text-xs text-ink-800/50">
                  {payment.reference} · {payment.createdAt.toLocaleString()}
                  {payment.providerMovement?.providerKey ? ` · ${payment.providerMovement.providerKey}` : ""}
                </p>
              </div>
              <div className="text-right">
                <p className="font-semibold text-brand-700">+{formatAmount(netSettlement.toString(), payment.currencyCode)}</p>
                <p className="text-xs text-ink-800/50">{payment.status}</p>
              </div>
            </div>
          ))}
          {payments.length === 0 ? <p className="p-8 text-center text-sm text-ink-800/50">No customer payments yet.</p> : null}
        </div>

        <div className="card p-5">
          <h2 className="font-semibold text-ink-900">Balances</h2>
          <div className="mt-4 space-y-4">
            {balances.map((balance) => (
              <div key={balance.id} className="border-b border-sand-100 pb-3 last:border-0">
                <div className="flex justify-between">
                  <span className="text-sm text-ink-800/60">{balance.currencyCode}</span>
                  <span className="text-sm font-semibold">{formatAmount(balance.balance.toString(), balance.currencyCode)}</span>
                </div>
                {(balance.pendingBalance.gt(0) || balance.reservedBalance.gt(0)) ? (
                  <div className="mt-1 text-xs text-ink-800/45">
                    Pending {formatAmount(balance.pendingBalance.toString(), balance.currencyCode)} · Reserved {formatAmount(balance.reservedBalance.toString(), balance.currencyCode)}
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
