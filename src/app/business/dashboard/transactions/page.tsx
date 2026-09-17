import crypto from "node:crypto";
import { Decimal } from "@prisma/client/runtime/library";
import { requireCurrentUserOrRedirect } from "@/app/actions/auth";
import { prisma } from "@/lib/db";
import { formatAmount } from "@/lib/currency";
import { getCardRefundedAmount } from "@/lib/gateway/card/refunds";
import { cardSettlementAmounts } from "@/lib/gateway/card/accounting";
import RefundPaymentForm from "./RefundPaymentForm";

export default async function BusinessTransactionsPage() {
  const user = await requireCurrentUserOrRedirect();
  const business = await prisma.businessAccount.findUniqueOrThrow({ where: { userId: user.id } });
  const payments = await prisma.transaction.findMany({
    where: {
      merchantAccountId: business.id,
      type: "MERCHANT_PAYMENT"
    },
    include: {
      merchantPayment: true,
      pricingQuote: true,
      refundsAsOriginal: true,
      providerMovement: true
    },
    orderBy: { createdAt: "desc" },
    take: 50
  });

  const displayPayments = await Promise.all(
    payments.map(async (transaction) => {
      const refunded = transaction.providerKind === "CARD"
        ? await getCardRefundedAmount(transaction.id)
        : transaction.refundsAsOriginal.reduce(
            (sum, item) => sum.add(item.amount),
            new Decimal(0)
          );
      const remaining = Decimal.max(transaction.amount.sub(refunded), new Decimal(0));
      let netSettlement = transaction.merchantPayment?.netSettlement ?? transaction.amount;
      if (transaction.providerKind === "CARD" && transaction.pricingQuote) {
        netSettlement = cardSettlementAmounts(
          transaction.amount,
          transaction.pricingQuote.feeAmount,
          transaction.pricingQuote.chargeMode
        ).merchantNet;
      }
      return { transaction, refunded, remaining, netSettlement };
    })
  );

  return (
    <div>
      <h1 className="mb-1 text-xl font-bold text-ink-900">Transactions</h1>
      <p className="mb-6 text-sm text-ink-800/60">Customer payments, payment methods and refund activity.</p>
      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-sand-100 text-left text-ink-800/50">
              <th className="p-3 font-medium">Date</th>
              <th className="p-3 font-medium">Reference</th>
              <th className="p-3 font-medium">Method</th>
              <th className="p-3 font-medium">Gross</th>
              <th className="p-3 font-medium">Fee</th>
              <th className="p-3 font-medium">Net settlement</th>
              <th className="p-3 font-medium">Refunded</th>
              <th className="p-3 font-medium">Refund</th>
            </tr>
          </thead>
          <tbody>
            {displayPayments.map(({ transaction, refunded, remaining, netSettlement }) => (
              <tr key={transaction.id} className="border-b border-sand-100 last:border-0 align-top">
                <td className="p-3 text-ink-800/70">{transaction.createdAt.toLocaleString()}</td>
                <td className="p-3 font-mono text-xs text-ink-800/60">
                  {transaction.reference}
                  <div className="mt-1 text-[11px] text-ink-800/40">{transaction.status}</div>
                </td>
                <td className="p-3 text-ink-800/70">
                  <span className="font-semibold text-ink-900">
                    {transaction.providerKind === "CARD" ? "Card" : "SawaPay"}
                  </span>
                  {transaction.providerMovement?.providerKey ? (
                    <div className="mt-1 text-[11px] text-ink-800/40">{transaction.providerMovement.providerKey}</div>
                  ) : null}
                </td>
                <td className="p-3 text-ink-900">
                  {formatAmount(transaction.amount.toString(), transaction.currencyCode)}
                </td>
                <td className="p-3 text-ink-800/70">
                  {formatAmount(transaction.feeAmount.toString(), transaction.currencyCode)}
                </td>
                <td className="p-3 font-medium text-ink-900">
                  {formatAmount(netSettlement.toString(), transaction.currencyCode)}
                </td>
                <td className="p-3">
                  <div>{formatAmount(refunded.toString(), transaction.currencyCode)}</div>
                  <div className="mt-1 text-xs text-ink-800/45">
                    {formatAmount(remaining.toString(), transaction.currencyCode)} remaining
                  </div>
                </td>
                <td className="p-3">
                  {transaction.status === "COMPLETED" && remaining.gt(0) ? (
                    <RefundPaymentForm
                      transactionId={transaction.id}
                      currencyCode={transaction.currencyCode}
                      maxAmount={remaining.toString()}
                      attemptId={crypto.randomUUID()}
                    />
                  ) : (
                    <span className="text-xs text-ink-800/40">
                      {remaining.lte(0) ? "Fully refunded" : "Unavailable"}
                    </span>
                  )}
                </td>
              </tr>
            ))}
            {displayPayments.length === 0 ? (
              <tr><td colSpan={8} className="p-6 text-center text-ink-800/50">No payments yet.</td></tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </div>
  );
}
