import { Decimal } from "@prisma/client/runtime/library";
import { prisma } from "@/lib/db";
import { generateTransactionReference } from "@/lib/accountNumber";
import { ensureWallet, debitWallet, creditWallet, LedgerError } from "@/lib/ledger";
import { calculateFee } from "@/lib/fees";
import { getProvider } from "@/lib/providers/registry";
import { ProviderNotConfiguredError } from "@/lib/providers/types";
import { writeAuditLog } from "@/lib/audit";
import { SYSTEM_REVENUE_USER_EMAIL } from "@/lib/ledger";

export interface InitiateWithdrawalParams {
  userId: string;
  amount: Decimal | string | number;
  currencyCode: string;
  channel: "mobile_money_vendor" | "bank" | "agent";
  destinationDetail: string; // e.g. masked phone/account, last 4 digits only
  providerKey?: string;
  idempotencyKey?: string;
}

/**
 * Withdrawal flow (spec section 18). The fee is debited immediately
 * and atomically along with the withdrawal amount — funds leave the
 * user's available balance right away — but the transaction stays
 * PENDING until the provider/agent/bank confirms disbursement. If it
 * fails, the funds are reversed back to the user (see failWithdrawal).
 */
export async function initiateWithdrawal(params: InitiateWithdrawalParams) {
  const amount = params.amount instanceof Decimal ? params.amount : new Decimal(params.amount);
  if (amount.lte(0)) throw new LedgerError("INVALID_AMOUNT", "Amount must be positive");

  const fee = calculateFee("WITHDRAWAL", amount);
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
        throw new LedgerError("ACCOUNT_NOT_ACTIVE", "Account is not active");
      }

      const wallet = await ensureWallet(tx, user.id);
      const systemUser = await tx.user.findUnique({ where: { email: SYSTEM_REVENUE_USER_EMAIL } });
      if (!systemUser) throw new LedgerError("REVENUE_ACCOUNT_MISSING", "Revenue account not seeded");
      const revenueWallet = await ensureWallet(tx, systemUser.id);

      const transaction = await tx.transaction.create({
        data: {
          reference,
          idempotencyKey: params.idempotencyKey,
          type: "WITHDRAWAL",
          status: "PENDING",
          currencyCode: params.currencyCode,
          amount,
          feeAmount: fee.feeAmount,
          senderUserId: user.id
        }
      });

      // Debit the full amount (including fee) up front so the funds
      // cannot be double-spent while the payout is in flight.
      await debitWallet(tx, {
        walletId: wallet.id,
        currencyCode: params.currencyCode,
        amount: fee.totalDebit,
        transactionId: transaction.id
      });

      if (fee.feeAmount.gt(0)) {
        await creditWallet(tx, {
          walletId: revenueWallet.id,
          currencyCode: params.currencyCode,
          amount: fee.feeAmount,
          transactionId: transaction.id
        });
      }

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
    return { transactionId: result.transaction.id, reference: result.transaction.reference, status: result.transaction.status };
  }

  if (params.providerKey) {
    const provider = getProvider(params.providerKey);
    if (provider) {
      try {
        const payoutResult = await provider.initiatePayout({
          amount: fee.recipientAmount.toString(),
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
  }

  return { transactionId: result.transaction.id, reference: result.transaction.reference, status: "PENDING" as const };
}

export async function completeWithdrawal(transactionId: string, providerReference?: string) {
  return prisma.$transaction(async (tx) => {
    const transaction = await tx.transaction.update({
      where: { id: transactionId },
      data: { status: "COMPLETED", completedAt: new Date() }
    });
    await tx.withdrawal.update({
      where: { transactionId },
      data: { status: "COMPLETED", providerReference }
    });
    await writeAuditLog(
      { actorType: "system", action: "withdrawal.completed", targetType: "Transaction", targetId: transactionId },
      tx
    );
    return transaction;
  });
}

/**
 * Reverses a withdrawal that failed at the provider/agent/bank —
 * credits the user back the full amount that was debited (spec:
 * withdrawal status supports Reversed).
 */
export async function reverseWithdrawal(transactionId: string, reason: string) {
  return prisma.$transaction(async (tx) => {
    const transaction = await tx.transaction.findUniqueOrThrow({ where: { id: transactionId } });
    if (transaction.status === "REVERSED" || transaction.status === "COMPLETED") {
      return transaction;
    }
    if (!transaction.senderUserId) throw new LedgerError("INVALID_STATE", "No sender on withdrawal");

    const wallet = await ensureWallet(tx, transaction.senderUserId);
    const totalToRefund = new Decimal(transaction.amount.toString()).add(
      new Decimal(transaction.feeAmount.toString())
    );

    await creditWallet(tx, {
      walletId: wallet.id,
      currencyCode: transaction.currencyCode,
      amount: totalToRefund,
      transactionId: transaction.id
    });

    const updated = await tx.transaction.update({
      where: { id: transactionId },
      data: { status: "REVERSED", failureReason: reason }
    });
    await tx.withdrawal.update({ where: { transactionId }, data: { status: "REVERSED" } });

    await writeAuditLog(
      { actorType: "system", action: "withdrawal.reversed", targetType: "Transaction", targetId: transactionId, metadata: { reason } },
      tx
    );

    return updated;
  });
}
