import { Decimal } from "@prisma/client/runtime/library";
import { prisma } from "@/lib/db";
import { generateTransactionReference } from "@/lib/accountNumber";
import { ensureWallet, creditWallet, LedgerError } from "@/lib/ledger";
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

/**
 * Starts a deposit. The transaction is created as PENDING and the
 * wallet is NOT credited yet — it is only credited once the provider
 * confirms success via a verified webhook (see the deposit webhook
 * handler), or, for providers without callbacks, an admin-verified
 * manual reconciliation. The frontend can never mark this successful.
 */
export async function initiateDeposit(params: InitiateDepositParams) {
  const amount = params.amount instanceof Decimal ? params.amount : new Decimal(params.amount);
  if (amount.lte(0)) throw new LedgerError("INVALID_AMOUNT", "Amount must be positive");

  const reference = generateTransactionReference();

  const transaction = await prisma.transaction.create({
    data: {
      reference,
      type: "DEPOSIT",
      status: "PENDING",
      currencyCode: params.currencyCode,
      amount,
      recipientUserId: params.userId
    }
  });

  const deposit = await prisma.deposit.create({
    data: {
      transactionId: transaction.id,
      userId: params.userId,
      channel: params.channel,
      status: "PENDING"
    }
  });

  if (params.channel === "mobile_money" && params.providerKey) {
    const provider = getProvider(params.providerKey);
    if (!provider) {
      throw new Error(`Unknown provider "${params.providerKey}"`);
    }
    try {
      const result = await provider.initiateCollection({
        amount: amount.toString(),
        currencyCode: params.currencyCode,
        payerMsisdnOrAccount: params.payerMsisdnOrAccount ?? "",
        reference
      });
      await prisma.deposit.update({
        where: { id: deposit.id },
        data: { providerReference: result.providerReference, providerKind: "MOBILE_MONEY" }
      });
    } catch (err) {
      if (err instanceof ProviderNotConfiguredError) {
        await prisma.transaction.update({
          where: { id: transaction.id },
          data: { status: "FAILED", failureReason: err.message }
        });
        await prisma.deposit.update({ where: { id: deposit.id }, data: { status: "FAILED" } });
      }
      throw err;
    }
  }

  return { transactionId: transaction.id, reference, status: "PENDING" as const };
}

/**
 * Called only from a verified provider webhook (or an admin manual
 * reconciliation action) — never directly from client-facing code.
 */
export async function confirmDeposit(transactionId: string, providerReference?: string) {
  return prisma.$transaction(async (tx) => {
    const transaction = await tx.transaction.findUnique({ where: { id: transactionId } });
    if (!transaction || transaction.type !== "DEPOSIT") {
      throw new LedgerError("NOT_FOUND", "Deposit transaction not found");
    }
    if (transaction.status === "COMPLETED") {
      return transaction; // idempotent — already processed
    }
    if (!transaction.recipientUserId) {
      throw new LedgerError("INVALID_STATE", "Deposit has no recipient");
    }

    const wallet = await ensureWallet(tx, transaction.recipientUserId);
    await creditWallet(tx, {
      walletId: wallet.id,
      currencyCode: transaction.currencyCode,
      amount: new Decimal(transaction.amount.toString()),
      transactionId: transaction.id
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
        metadata: { providerReference }
      },
      tx
    );

    return updated;
  });
}
