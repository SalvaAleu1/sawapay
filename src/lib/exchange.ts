import "server-only";
import { Decimal } from "@prisma/client/runtime/library";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { generateTransactionReference } from "@/lib/accountNumber";
import { positiveMoney, normalizeMoney } from "@/lib/core/money";
import { LedgerError } from "@/lib/financial/errors";
import { ensureWallet, debitAvailable, creditAvailable } from "@/lib/financial/walletEngine";
import { getFxClearingAccount, getUserWalletLiabilityAccount, postJournal } from "@/lib/financial/generalLedger";
import { checkDailyPersonalLimit } from "@/lib/ledger";
import { writeAuditLog } from "@/lib/audit";
import { createNotification } from "@/lib/notifications";

type Tx = Prisma.TransactionClient;

async function resolveRate(tx: Tx, fromCurrencyCode: string, toCurrencyCode: string) {
  const direct = await tx.exchangeRate.findFirst({
    where: { baseCurrencyCode: fromCurrencyCode, quoteCurrencyCode: toCurrencyCode, isActive: true },
    orderBy: { createdAt: "desc" }
  });
  if (direct) {
    if (direct.buyRate.lte(0)) throw new LedgerError("FX_RATE_INVALID", "The active exchange rate is invalid.");
    return { rateSourceId: direct.id, rateDirection: "DIRECT_BUY", effectiveRate: direct.buyRate, capturedAt: direct.createdAt };
  }
  const inverse = await tx.exchangeRate.findFirst({
    where: { baseCurrencyCode: toCurrencyCode, quoteCurrencyCode: fromCurrencyCode, isActive: true },
    orderBy: { createdAt: "desc" }
  });
  if (inverse) {
    if (inverse.sellRate.lte(0)) throw new LedgerError("FX_RATE_INVALID", "The active exchange rate is invalid.");
    return { rateSourceId: inverse.id, rateDirection: "INVERSE_SELL", effectiveRate: new Decimal(1).div(inverse.sellRate), capturedAt: inverse.createdAt };
  }
  throw new LedgerError("FX_RATE_UNAVAILABLE", \`No active SawaPay exchange rate exists for \${fromCurrencyCode}/\${toCurrencyCode}.\`);
}

export async function previewExchange(input: { userId: string; fromCurrencyCode: string; toCurrencyCode: string; amount: Decimal | string | number }) {
  if (input.fromCurrencyCode === input.toCurrencyCode) throw new LedgerError("FX_PAIR_INVALID", "Choose two different currencies.");
  const sourceAmount = positiveMoney(input.amount, input.fromCurrencyCode);
  return prisma.$transaction(async (tx) => {
    const user = await tx.user.findUnique({ where: { id: input.userId } });
    if (!user || user.status !== "ACTIVE") throw new LedgerError("ACCOUNT_NOT_ACTIVE", "Your account is not active.");
    const rate = await resolveRate(tx, input.fromCurrencyCode, input.toCurrencyCode);
    const destinationAmount = positiveMoney(normalizeMoney(sourceAmount.mul(rate.effectiveRate), input.toCurrencyCode), input.toCurrencyCode);
    const wallet = await ensureWallet(tx, user.id);
    const balance = await tx.walletBalance.findUnique({ where: { walletId_currencyCode: { walletId: wallet.id, currencyCode: input.fromCurrencyCode } } });
    return { fromCurrencyCode: input.fromCurrencyCode, toCurrencyCode: input.toCurrencyCode, sourceAmount: sourceAmount.toString(), destinationAmount: destinationAmount.toString(), rateUsed: rate.effectiveRate.toString(), rateCapturedAt: rate.capturedAt, availableBalance: new Decimal(balance?.balance ?? 0).toString() };
  });
}

export async function executeExchange(input: { userId: string; fromCurrencyCode: string; toCurrencyCode: string; amount: Decimal | string | number }) {
  if (input.fromCurrencyCode === input.toCurrencyCode) throw new LedgerError("FX_PAIR_INVALID", "Choose two different currencies.");
  const sourceAmount = positiveMoney(input.amount, input.fromCurrencyCode);
  const result = await prisma.$transaction(async (tx) => {
    const user = await tx.user.findUnique({ where: { id: input.userId } });
    if (!user || user.status !== "ACTIVE") throw new LedgerError("ACCOUNT_NOT_ACTIVE", "Your account is not active.");
    const rate = await resolveRate(tx, input.fromCurrencyCode, input.toCurrencyCode);
    const destinationAmount = positiveMoney(normalizeMoney(sourceAmount.mul(rate.effectiveRate), input.toCurrencyCode), input.toCurrencyCode);
    const usdEquivalentAmount = await checkDailyPersonalLimit(tx, user.id, sourceAmount, input.fromCurrencyCode);
    const wallet = await ensureWallet(tx, user.id);
    const reference = generateTransactionReference();
    const transaction = await tx.transaction.create({ data: { reference, type: "EXCHANGE", status: "PROCESSING", currencyCode: input.fromCurrencyCode, amount: sourceAmount, feeAmount: 0, exchangeRateUsed: rate.effectiveRate, usdEquivalentAmount, description: \`Exchange \${input.fromCurrencyCode} to \${input.toCurrencyCode}\`, senderUserId: user.id } });
    await tx.exchangeExecution.create({ data: { transactionId: transaction.id, sourceCurrencyCode: input.fromCurrencyCode, destinationCurrencyCode: input.toCurrencyCode, sourceAmount, destinationAmount, rateUsed: rate.effectiveRate, rateSourceId: rate.rateSourceId, rateDirection: rate.rateDirection, rateCapturedAt: rate.capturedAt } });
    await debitAvailable(tx, { walletId: wallet.id, currencyCode: input.fromCurrencyCode, amount: sourceAmount, transactionId: transaction.id });
    await creditAvailable(tx, { walletId: wallet.id, currencyCode: input.toCurrencyCode, amount: destinationAmount, transactionId: transaction.id });
    const sourceLiability = await getUserWalletLiabilityAccount(tx, user.id, input.fromCurrencyCode);
    const destinationLiability = await getUserWalletLiabilityAccount(tx, user.id, input.toCurrencyCode);
    const sourceClearing = await getFxClearingAccount(tx, input.fromCurrencyCode);
    const destinationClearing = await getFxClearingAccount(tx, input.toCurrencyCode);
    await postJournal(tx, {
      transactionId: transaction.id,
      description: "SawaPay wallet currency exchange",
      metadata: { reference, rateSourceId: rate.rateSourceId, rateDirection: rate.rateDirection, rateUsed: rate.effectiveRate.toString(), destinationAmount: destinationAmount.toString(), destinationCurrencyCode: input.toCurrencyCode },
      lines: [
        { ledgerAccountId: sourceLiability.id, direction: "DEBIT", amount: sourceAmount },
        { ledgerAccountId: sourceClearing.id, direction: "CREDIT", amount: sourceAmount },
        { ledgerAccountId: destinationClearing.id, direction: "DEBIT", amount: destinationAmount },
        { ledgerAccountId: destinationLiability.id, direction: "CREDIT", amount: destinationAmount }
      ]
    });
    const completed = await tx.transaction.update({ where: { id: transaction.id }, data: { status: "COMPLETED", completedAt: new Date() } });
    await writeAuditLog({ actorType: "user", actorId: user.id, action: "exchange.completed", targetType: "Transaction", targetId: completed.id, metadata: { reference, fromCurrencyCode: input.fromCurrencyCode, toCurrencyCode: input.toCurrencyCode, sourceAmount: sourceAmount.toString(), destinationAmount: destinationAmount.toString(), rateUsed: rate.effectiveRate.toString() } }, tx);
    return { transactionId: completed.id, reference, fromCurrencyCode: input.fromCurrencyCode, toCurrencyCode: input.toCurrencyCode, sourceAmount: sourceAmount.toString(), destinationAmount: destinationAmount.toString(), rateUsed: rate.effectiveRate.toString() };
  }, { isolationLevel: "Serializable" });
  await createNotification({ userId: input.userId, category: "transaction", title: "Currency exchange completed", body: \`You converted \${result.sourceAmount} \${result.fromCurrencyCode} to \${result.destinationAmount} \${result.toCurrencyCode}. Reference \${result.reference}.\`, email: true }).catch((error) => console.error("notification enqueue failed", error));
  return result;
}
