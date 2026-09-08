import Link from "next/link";
import { notFound } from "next/navigation";
import { requireCurrentUserOrRedirect } from "@/app/actions/auth";
import { prisma } from "@/lib/db";
import { formatAmount } from "@/lib/currency";

export default async function TransactionDetailsPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, user] = await Promise.all([params, requireCurrentUserOrRedirect()]);
  const transaction = await prisma.transaction.findFirst({
    where: {
      id,
      OR: [{ senderUserId: user.id }, { recipientUserId: user.id }]
    },
    include: {
      currency: true,
      ledgerEntries: { orderBy: { createdAt: "asc" } },
      merchantPayment: { include: { businessAccount: true } },
      deposit: true,
      withdrawal: true,
      internalTransfer: true,
      pricingQuote: true,
      providerMovement: true,
      bankFundingInstruction: { include: { settlementAccount: true } },
      bankPayoutInstruction: true,
      settlementItem: { include: { batch: true } }
    }
  });
  if (!transaction) notFound();

  const incoming =
    transaction.recipientUserId === user.id && transaction.senderUserId !== user.id;

  return (
    <div className="space-y-6">
      <div>
        <Link href="/dashboard/transactions" className="text-sm font-semibold text-brand-700">← Transactions</Link>
        <h1 className="mt-3 text-2xl font-bold text-ink-900">Transaction details</h1>
        <p className="mt-1 font-mono text-xs text-ink-800/50">{transaction.reference}</p>
      </div>

      <section className="card p-6">
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div>
            <p className="text-sm text-ink-800/50">{transaction.type.replaceAll("_", " ")}</p>
            <p className={`mt-2 text-3xl font-bold ${incoming ? "text-brand-700" : "text-ink-900"}`}>
              {incoming ? "+" : "−"}{formatAmount(transaction.amount.toString(), transaction.currencyCode)}
            </p>
          </div>
          <span className="rounded-full bg-sand-100 px-3 py-1 text-xs font-semibold">{transaction.status}</span>
        </div>

        <div className="mt-6 grid gap-4 border-t border-sand-100 pt-5 sm:grid-cols-2">
          <div><p className="text-xs text-ink-800/50">Date</p><p className="mt-1 text-sm">{transaction.createdAt.toLocaleString()}</p></div>
          <div><p className="text-xs text-ink-800/50">Fee</p><p className="mt-1 text-sm">{formatAmount(transaction.feeAmount.toString(), transaction.currencyCode)}</p></div>
          <div><p className="text-xs text-ink-800/50">Description</p><p className="mt-1 text-sm">{transaction.description || "—"}</p></div>
          <div><p className="text-xs text-ink-800/50">Provider reference</p><p className="mt-1 text-sm font-mono">{transaction.providerReference || "Internal / manual rail"}</p></div>

          {transaction.internalTransfer && (
            <div>
              <p className="text-xs text-ink-800/50">Internal transfer</p>
              <p className="mt-1 text-sm">
                {transaction.internalTransfer.classification.replace("_", " ")} · {transaction.internalTransfer.senderIdentifierSnapshot} → {transaction.internalTransfer.recipientIdentifierSnapshot}
              </p>
            </div>
          )}

          {transaction.pricingQuote && (
            <div>
              <p className="text-xs text-ink-800/50">Dynamic pricing</p>
              <p className="mt-1 text-sm">{transaction.pricingQuote.effectiveFeeBps} bps effective · {transaction.pricingQuote.chargeMode.replaceAll("_", " ")}</p>
            </div>
          )}

          {transaction.providerMovement && (
            <div>
              <p className="text-xs text-ink-800/50">External rail</p>
              <p className="mt-1 text-sm">{transaction.providerMovement.providerKey} · {transaction.providerMovement.providerStatus || transaction.providerMovement.status}</p>
            </div>
          )}

          {transaction.bankFundingInstruction && (
            <div>
              <p className="text-xs text-ink-800/50">Bank funding</p>
              <p className="mt-1 text-sm font-mono">{transaction.bankFundingInstruction.reference}</p>
              <p className="mt-1 text-xs text-ink-800/50">{transaction.bankFundingInstruction.settlementAccount.bankName} · {transaction.bankFundingInstruction.settlementAccount.accountNumberMasked}</p>
            </div>
          )}

          {transaction.bankPayoutInstruction && (
            <div>
              <p className="text-xs text-ink-800/50">Bank beneficiary</p>
              <p className="mt-1 text-sm">{transaction.bankPayoutInstruction.beneficiaryName} · {transaction.bankPayoutInstruction.bankName} · {transaction.bankPayoutInstruction.accountNumberMasked}</p>
            </div>
          )}

          {transaction.settlementItem && (
            <div>
              <p className="text-xs text-ink-800/50">Settlement batch</p>
              <p className="mt-1 text-sm">{transaction.settlementItem.batch.reference} · {transaction.settlementItem.status}</p>
            </div>
          )}
        </div>
      </section>

      <section className="card p-6">
        <h2 className="font-semibold text-ink-900">Ledger activity</h2>
        <div className="mt-4 space-y-3">
          {transaction.ledgerEntries.map((entry) => (
            <div key={entry.id} className="flex justify-between border-b border-sand-100 pb-3 text-sm last:border-0">
              <span className="text-ink-800/60">{entry.direction} · {entry.createdAt.toLocaleTimeString()}</span>
              <span className="font-medium">{formatAmount(entry.amount.toString(), entry.currencyCode)}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
