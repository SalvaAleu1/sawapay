import crypto from "node:crypto";
import { Decimal } from "@prisma/client/runtime/library";
import { requireCurrentUserOrRedirect } from "@/app/actions/auth";
import { prisma } from "@/lib/db";
import { formatAmount } from "@/lib/currency";
import RefundPaymentForm from "./RefundPaymentForm";

export default async function BusinessTransactionsPage() {
  const user = await requireCurrentUserOrRedirect();
  const business = await prisma.businessAccount.findUniqueOrThrow({ where: { userId: user.id } });
  const payments = await prisma.merchantPayment.findMany({
    where: { businessAccountId: business.id },
    include: { transaction: { include: { refundsAsOriginal: true } } },
    orderBy: { createdAt: "desc" },
    take: 50
  });

  return (
    <div>
      <h1 className="text-xl font-bold text-ink-900 mb-1">Transactions</h1>
      <p className="text-sm text-ink-800/60 mb-6">Customer payments, refund history, and remaining refundable principal.</p>
      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-sand-100 text-left text-ink-800/50">
              <th className="p-3 font-medium">Date</th>
              <th className="p-3 font-medium">Reference</th>
              <th className="p-3 font-medium">Gross</th>
              <th className="p-3 font-medium">Fee</th>
              <th className="p-3 font-medium">Net settlement</th>
              <th className="p-3 font-medium">Refunded</th>
              <th className="p-3 font-medium">Refund</th>
            </tr>
          </thead>
          <tbody>
            {payments.map((p) => {
              const refunded = p.transaction.refundsAsOriginal.reduce(
                (sum, item) => sum.add(item.amount), new Decimal(0)
              );
              const remaining = p.transaction.amount.sub(refunded);
              return (
                <tr key={p.id} className="border-b border-sand-100 last:border-0 align-top">
                  <td className="p-3 text-ink-800/70">{p.createdAt.toLocaleString()}</td>
                  <td className="p-3 font-mono text-xs text-ink-800/60">
                    {p.transaction.reference}
                    <div className="mt-1 text-[11px] text-ink-800/40">{p.transaction.status}</div>
                  </td>
                  <td className="p-3 text-ink-900">{formatAmount(p.transaction.amount.toString(), p.transaction.currencyCode)}</td>
                  <td className="p-3 text-ink-800/70">{formatAmount(p.transaction.feeAmount.toString(), p.transaction.currencyCode)}</td>
                  <td className="p-3 font-medium text-ink-900">{formatAmount(p.netSettlement.toString(), p.transaction.currencyCode)}</td>
                  <td className="p-3">
                    <div>{formatAmount(refunded.toString(), p.transaction.currencyCode)}</div>
                    <div className="mt-1 text-xs text-ink-800/45">{formatAmount(remaining.toString(), p.transaction.currencyCode)} remaining</div>
                  </td>
                  <td className="p-3">
                    {p.transaction.status === "COMPLETED" && remaining.gt(0) ? (
                      <RefundPaymentForm
                        transactionId={p.transaction.id}
                        currencyCode={p.transaction.currencyCode}
                        maxAmount={remaining.toString()}
                        attemptId={crypto.randomUUID()}
                      />
                    ) : <span className="text-xs text-ink-800/40">Fully refunded</span>}
                  </td>
                </tr>
              );
            })}
            {payments.length === 0 && <tr><td colSpan={7} className="p-6 text-center text-ink-800/50">No payments yet.</td></tr>}
          </tbody>
        </table>
      </div>
      <p className="mt-4 text-xs leading-5 text-ink-800/50">
        Refunds return the requested payment principal to the customer. The original SawaPay transaction fee is not automatically reversed; refund policy changes must be configured explicitly rather than hidden inside a refund amount.
      </p>
    </div>
  );
}
