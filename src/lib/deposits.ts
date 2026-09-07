import { Decimal } from "@prisma/client/runtime/library";
import { prisma } from "@/lib/db";
import { generateTransactionReference } from "@/lib/accountNumber";
import { LedgerError } from "@/lib/ledger";
import {
  ensureWallet,
  increasePending,
  decreasePending,
  settlePendingCredit
} from "@/lib/financial/walletEngine";
import {
  getDepositClearingAccount,
  getUserWalletLiabilityAccount,
  postJournal
} from "@/lib/financial/generalLedger";
import { positiveMoney } from "@/lib/core/money";
import { getProvider } from "@/lib/providers/registry";
import { ProviderNotConfiguredError } from "@/lib/providers/types";
import { writeAuditLog } from "@/lib/audit";

export interface InitiateDepositParams {
  userId: string;
  amount: Decimal | string | number;
  currencyCode: string;
  channel: "mobile_money" | "bank" | "other";
  providerKey?: string;
  payerMsisdnOrAccount?: string;
}

export async function initiateDeposit(params: InitiateDepositParams) {
  const amount = positiveMoney(params.amount, params.currencyCode);
  const reference = generateTransactionReference();

  const created = await prisma.$transaction(async (tx) => {
    const user = await tx.user.findUnique({ where: { id: params.userId } });
    if (!user || user.status !== "ACTIVE") {
      throw new LedgerError("ACCOUNT_NOT_ACTIVE", "Complete account verification before adding money.");
    }

    const wallet = await ensureWallet(tx, user.id);
    const transaction = await tx.transaction.create({
      data: {
        reference,
        type: "DEPOSIT",
        status: "PENDING",
        currencyCode: params.currencyCode,
        amount,
        recipientUserId: params.userId
      }
    });

    const deposit = await tx.deposit.create({
      data: {
        transactionId: transaction.id,
        userId: params.userId,
        channel: params.channel,
        status: "PENDING"
      }
    });

    await increasePending(tx, {
      walletId: wallet.id,
      currencyCode: params.currencyCode,
      amount
    });

    return { transaction, deposit, walletId: wallet.id };
  });

  if (params.channel === "mobile_money" && params.providerKey) {
    const provider = getProvider(params.providerKey);
    if (!provider) {
      await failPendingDeposit(created.transaction.id, "Unknown payment provider.");
      throw new Error("Unknown provider " + params.providerKey);
    }

    try {
      const result = await provider.initiateCollection({
        amount: amount.toString(),
        currencyCode: params.currencyCode,
        payerMsisdnOrAccount: params.payerMsisdnOrAccount ?? "",
        reference
      });

      await prisma.deposit.update({
        where: { id: created.deposit.id },
        data: {
          providerReference: result.providerReference,
          providerKind: "MOBILE_MONEY"
        }
      });
    } catch (err) {
      if (err instanceof ProviderNotConfiguredError) {
        await failPendingDeposit(created.transaction.id, err.message);
      }
      throw err;
    }
  }

  return { transactionId: created.transaction.id, reference, status: "PENDING" as const };
}

export async function failPendingDeposit(transactionId: string, reason: string) {
  return prisma.$transaction(async (tx) => {
    const transaction = await tx.transaction.findUnique({
      where: { id: transactionId },
      include: { deposit: true }
    });
    if (!transaction || transaction.type !== "DEPOSIT" || !transaction.recipientUserId) {
      throw new LedgerError("NOT_FOUND", "Deposit transaction not found.");
    }
    if (transaction.status === "FAILED" || transaction.status === "CANCELLED") return transaction;
    if (transaction.status === "COMPLETED") {
      throw new LedgerError("INVALID_STATE", "A completed deposit cannot be failed.");
    }

    const wallet = await ensureWallet(tx, transaction.recipientUserId);
    await decreasePending(tx, {
      walletId: wallet.id,
      currencyCode: transaction.currencyCode,
      amount: transaction.amount
    });

    await tx.deposit.update({
      where: { transactionId },
      data: { status: "FAILED" }
    });
    const updated = await tx.transaction.update({
      where: { id: transactionId },
      data: { status: "FAILED", failureReason: reason }
    });

    await writeAuditLog(
      {
        actorType: "system",
        action: "deposit.failed",
        targetType: "Transaction",
        targetId: transactionId,
        metadata: { reason }
      },
      tx
    );
    return updated;
  });
}

export async function confirmDeposit(transactionId: string, providerReference?: string) {
  return prisma.$transaction(
    async (tx) => {
      const transaction = await tx.transaction.findUnique({ where: { id: transactionId } });
      if (!transaction || transaction.type !== "DEPOSIT") {
        throw new LedgerError("NOT_FOUND", "Deposit transaction not found.");
      }
      if (transaction.status === "COMPLETED") return transaction;
      if (transaction.status !== "PENDING" && transaction.status !== "PROCESSING") {
        throw new LedgerError("INVALID_STATE", "Deposit is not awaiting confirmation.");
      }
      if (!transaction.recipientUserId) {
        throw new LedgerError("INVALID_STATE", "Deposit has no recipient.");
      }

      const amount = positiveMoney(transaction.amount, transaction.currencyCode);
      const wallet = await ensureWallet(tx, transaction.recipientUserId);

      await settlePendingCredit(tx, {
        walletId: wallet.id,
        currencyCode: transaction.currencyCode,
        amount,
        transactionId: transaction.id
      });

      const clearing = await getDepositClearingAccount(tx, transaction.currencyCode);
      const customerLiability = await getUserWalletLiabilityAccount(
        tx,
        transaction.recipientUserId,
        transaction.currencyCode
      );

      await postJournal(tx, {
        transactionId: transaction.id,
        description: "Confirmed wallet deposit",
        metadata: providerReference ? { providerReference } : undefined,
        lines: [
          { ledgerAccountId: clearing.id, direction: "DEBIT", amount },
          { ledgerAccountId: customerLiability.id, direction: "CREDIT", amount }
        ]
      });

      const updated = await tx.transaction.update({
        where: { id: transaction.id },
        data: { status: "COMPLETED", completedAt: new Date() }
      });

      await tx.deposit.update({
        where: { transactionId: transaction.id },
        data: { status: "COMPLETED", providerReference }
      });

      await writeAuditLog(
        {
          actorType: "system",
          action: "deposit.confirmed",
          targetType: "Transaction",
          targetId: transaction.id,
          metadata: providerReference ? { providerReference } : undefined
        },
        tx
      );

      return updated;
    },
    { isolationLevel: "Serializable" }
  );
}
