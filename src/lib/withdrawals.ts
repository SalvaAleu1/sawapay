import { Decimal } from "@prisma/client/runtime/library";
import { prisma } from "@/lib/db";
import { generateTransactionReference } from "@/lib/accountNumber";
import {
  ensureWallet,
  debitWallet,
  creditWallet,
  LedgerError,
  checkDailyPersonalLimit,
  SYSTEM_REVENUE_USER_EMAIL
} from "@/lib/ledger";
import { calculateFee } from "@/lib/fees";
import { normalizeMoney, positiveMoney } from "@/lib/core/money";
import {
  getPayoutClearingAccount,
  getRevenueAccount,
  getUserWalletLiabilityAccount,
  postJournal,
  reversePostedJournalsForTransaction
} from "@/lib/financial/generalLedger";
import { getProvider } from "@/lib/providers/registry";
import { ProviderNotConfiguredError } from "@/lib/providers/types";
import { writeAuditLog } from "@/lib/audit";

export interface InitiateWithdrawalParams {
  userId: string;
  amount: Decimal | string | number;
  currencyCode: string;
  channel: "mobile_money_vendor" | "bank" | "agent";
  destinationDetail: string;
  providerKey?: string;
  idempotencyKey?: string;
}

export async function initiateWithdrawal(params: InitiateWithdrawalParams) {
  const amount = positiveMoney(params.amount, params.currencyCode);
  const rawFee = calculateFee("WITHDRAWAL", amount);
  const feeAmount = normalizeMoney(rawFee.feeAmount, params.currencyCode);
  const totalDebit = amount.add(feeAmount);
  const reference = generateTransactionReference();

  const result = await prisma.$transaction(
    async (tx) => {
      if (params.idempotencyKey) {
        const existing = await tx.transaction.findUnique({
          where: { idempotencyKey: params.idempotencyKey }
        });
        if (existing) return { transaction: existing, alreadyExisted: true };
      }

      const user = await tx.user.findUnique({ where: { id: params.userId } });
      if (!user || user.status !== "ACTIVE") {
        throw new LedgerError("ACCOUNT_NOT_ACTIVE", "Account is not active.");
      }

      const usdEquivalentAmount = await checkDailyPersonalLimit(
        tx,
        user.id,
        totalDebit,
        params.currencyCode
      );

      const wallet = await ensureWallet(tx, user.id);
      const systemUser = await tx.user.findUnique({ where: { email: SYSTEM_REVENUE_USER_EMAIL } });
      if (!systemUser) throw new LedgerError("REVENUE_ACCOUNT_MISSING", "Revenue account not seeded.");
      const revenueWallet = await ensureWallet(tx, systemUser.id);

      const transaction = await tx.transaction.create({
        data: {
          reference,
          idempotencyKey: params.idempotencyKey,
          type: "WITHDRAWAL",
          status: "PENDING",
          currencyCode: params.currencyCode,
          amount,
          feeAmount,
          usdEquivalentAmount,
          senderUserId: user.id
        }
      });

      await debitWallet(tx, {
        walletId: wallet.id,
        currencyCode: params.currencyCode,
        amount: totalDebit,
        transactionId: transaction.id
      });

      if (feeAmount.gt(0)) {
        await creditWallet(tx, {
          walletId: revenueWallet.id,
          currencyCode: params.currencyCode,
          amount: feeAmount,
          transactionId: transaction.id
        });
      }

      const customerLiability = await getUserWalletLiabilityAccount(
        tx,
        user.id,
        params.currencyCode
      );
      const payoutClearing = await getPayoutClearingAccount(tx, params.currencyCode);
      const revenue = feeAmount.gt(0)
        ? await getRevenueAccount(tx, params.currencyCode)
        : null;

      await postJournal(tx, {
        transactionId: transaction.id,
        description: "Withdrawal initiated",
        metadata: { channel: params.channel },
        lines: [
          { ledgerAccountId: customerLiability.id, direction: "DEBIT", amount: totalDebit },
          { ledgerAccountId: payoutClearing.id, direction: "CREDIT", amount },
          ...(revenue
            ? [{ ledgerAccountId: revenue.id, direction: "CREDIT" as const, amount: feeAmount }]
            : [])
        ]
      });

      await tx.withdrawal.create({
        data: {
          transactionId: transaction.id,
          userId: user.id,
          channel: params.channel,
          destinationDetail: params.destinationDetail,
          status: "PENDING"
        }
      });

      return { transaction, alreadyExisted: false };
    },
    { isolationLevel: "Serializable" }
  );

  if (result.alreadyExisted) {
    return {
      transactionId: result.transaction.id,
      reference: result.transaction.reference,
      status: result.transaction.status
    };
  }

  if (params.providerKey) {
    const provider = getProvider(params.providerKey);
    if (!provider) {
      await reverseWithdrawal(result.transaction.id, "Unknown payout provider.");
      throw new Error("Unknown provider " + params.providerKey);
    }

    try {
      const payoutResult = await provider.initiatePayout({
        amount: amount.toString(),
        currencyCode: params.currencyCode,
        recipientMsisdnOrAccount: params.destinationDetail,
        reference
      });
      await prisma.withdrawal.update({
        where: { transactionId: result.transaction.id },
        data: { providerReference: payoutResult.providerReference }
      });
    } catch (err) {
      if (err instanceof ProviderNotConfiguredError) {
        await reverseWithdrawal(result.transaction.id, err.message);
      }
      throw err;
    }
  }

  return {
    transactionId: result.transaction.id,
    reference: result.transaction.reference,
    status: "PENDING" as const
  };
}

export async function completeWithdrawal(transactionId: string, providerReference?: string) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.transaction.findUnique({ where: { id: transactionId } });
    if (!existing || existing.type !== "WITHDRAWAL") {
      throw new LedgerError("NOT_FOUND", "Withdrawal transaction not found.");
    }
    if (existing.status === "COMPLETED") return existing;
    if (existing.status !== "PENDING" && existing.status !== "PROCESSING") {
      throw new LedgerError("INVALID_STATE", "Withdrawal is not awaiting settlement.");
    }

    const transaction = await tx.transaction.update({
      where: { id: transactionId },
      data: { status: "COMPLETED", completedAt: new Date() }
    });
    await tx.withdrawal.update({
      where: { transactionId },
      data: { status: "COMPLETED", providerReference }
    });
    await writeAuditLog(
      {
        actorType: "system",
        action: "withdrawal.completed",
        targetType: "Transaction",
        targetId: transactionId,
        metadata: providerReference ? { providerReference } : undefined
      },
      tx
    );
    return transaction;
  });
}

export async function reverseWithdrawal(transactionId: string, reason: string) {
  return prisma.$transaction(
    async (tx) => {
      const transaction = await tx.transaction.findUniqueOrThrow({ where: { id: transactionId } });
      if (transaction.status === "REVERSED") return transaction;
      if (transaction.status === "COMPLETED") {
        throw new LedgerError("INVALID_STATE", "A completed withdrawal requires a settlement reversal workflow.");
      }
      if (!transaction.senderUserId) {
        throw new LedgerError("INVALID_STATE", "Withdrawal has no sender.");
      }

      const amount = positiveMoney(transaction.amount, transaction.currencyCode);
      const feeAmount = normalizeMoney(transaction.feeAmount, transaction.currencyCode);
      const totalToRefund = amount.add(feeAmount);

      const wallet = await ensureWallet(tx, transaction.senderUserId);
      await creditWallet(tx, {
        walletId: wallet.id,
        currencyCode: transaction.currencyCode,
        amount: totalToRefund,
        transactionId: transaction.id
      });

      if (feeAmount.gt(0)) {
        const systemUser = await tx.user.findUnique({ where: { email: SYSTEM_REVENUE_USER_EMAIL } });
        if (!systemUser) throw new LedgerError("REVENUE_ACCOUNT_MISSING", "Revenue account not seeded.");
        const revenueWallet = await ensureWallet(tx, systemUser.id);
        await debitWallet(tx, {
          walletId: revenueWallet.id,
          currencyCode: transaction.currencyCode,
          amount: feeAmount,
          transactionId: transaction.id
        });
      }

      await reversePostedJournalsForTransaction(tx, transaction.id, reason);

      const updated = await tx.transaction.update({
        where: { id: transactionId },
        data: { status: "REVERSED", failureReason: reason }
      });
      await tx.withdrawal.update({
        where: { transactionId },
        data: { status: "REVERSED" }
      });

      await writeAuditLog(
        {
          actorType: "system",
          action: "withdrawal.reversed",
          targetType: "Transaction",
          targetId: transactionId,
          metadata: { reason }
        },
        tx
      );

      return updated;
    },
    { isolationLevel: "Serializable" }
  );
}
