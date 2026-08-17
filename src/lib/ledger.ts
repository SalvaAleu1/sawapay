import { Decimal } from "@prisma/client/runtime/library";
import type { Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "@/lib/db";
import { generateTransactionReference } from "@/lib/accountNumber";
import { calculateFee, type FeeKind } from "@/lib/fees";
import { writeAuditLog } from "@/lib/audit";

type Tx = Prisma.TransactionClient;

export const SYSTEM_REVENUE_USER_EMAIL = "revenue@sawapay.internal";

export class LedgerError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
    this.name = "LedgerError";
  }
}

/**
 * Ensures a user has a wallet row. Wallets are created lazily on
 * first use (e.g. at registration) but this guards any call site.
 */
export async function ensureWallet(tx: Tx, userId: string) {
  return tx.wallet.upsert({
    where: { userId },
    update: {},
    create: { userId }
  });
}

async function getOrCreateBalanceRow(tx: Tx, walletId: string, currencyCode: string) {
  return tx.walletBalance.upsert({
    where: { walletId_currencyCode: { walletId, currencyCode } },
    update: {},
    create: { walletId, currencyCode, balance: new Decimal(0) }
  });
}

/**
 * Debits a wallet. Locks the balance row for the duration of the
 * enclosing transaction (via SELECT ... FOR UPDATE) so concurrent
 * debits against the same wallet cannot race past a zero balance.
 */
async function debitWallet(
  tx: Tx,
  args: { walletId: string; currencyCode: string; amount: Decimal; transactionId: string }
) {
  const { walletId, currencyCode, amount, transactionId } = args;
  if (amount.lte(0)) throw new LedgerError("INVALID_AMOUNT", "Debit amount must be positive");

  await getOrCreateBalanceRow(tx, walletId, currencyCode);

  const locked = await tx.$queryRaw<{ id: string; balance: string }[]>`
    SELECT "id", "balance" FROM "WalletBalance"
    WHERE "walletId" = ${walletId} AND "currencyCode" = ${currencyCode}
    FOR UPDATE
  `;
  const row = locked[0];
  if (!row) throw new LedgerError("WALLET_NOT_FOUND", "Wallet balance row not found");

  const currentBalance = new Decimal(row.balance);
  if (currentBalance.lt(amount)) {
    throw new LedgerError("INSUFFICIENT_BALANCE", "Insufficient balance");
  }
  const newBalance = currentBalance.sub(amount);

  await tx.walletBalance.update({
    where: { id: row.id },
    data: { balance: newBalance }
  });

  await tx.ledgerEntry.create({
    data: {
      transactionId,
      walletId,
      currencyCode,
      direction: "DEBIT",
      amount,
      balanceAfter: newBalance
    }
  });

  return newBalance;
}

async function creditWallet(
  tx: Tx,
  args: { walletId: string; currencyCode: string; amount: Decimal; transactionId: string }
) {
  const { walletId, currencyCode, amount, transactionId } = args;
  if (amount.lte(0)) throw new LedgerError("INVALID_AMOUNT", "Credit amount must be positive");

  await getOrCreateBalanceRow(tx, walletId, currencyCode);

  const locked = await tx.$queryRaw<{ id: string; balance: string }[]>`
    SELECT "id", "balance" FROM "WalletBalance"
    WHERE "walletId" = ${walletId} AND "currencyCode" = ${currencyCode}
    FOR UPDATE
  `;
  const row = locked[0];
  if (!row) throw new LedgerError("WALLET_NOT_FOUND", "Wallet balance row not found");

  const newBalance = new Decimal(row.balance).add(amount);

  await tx.walletBalance.update({
    where: { id: row.id },
    data: { balance: newBalance }
  });

  await tx.ledgerEntry.create({
    data: {
      transactionId,
      walletId,
      currencyCode,
      direction: "CREDIT",
      amount,
      balanceAfter: newBalance
    }
  });

  return newBalance;
}

async function getRevenueWalletId(tx: Tx): Promise<string> {
  const systemUser = await tx.user.findUnique({ where: { email: SYSTEM_REVENUE_USER_EMAIL } });
  if (!systemUser) {
    throw new LedgerError(
      "REVENUE_ACCOUNT_MISSING",
      "SawaPay revenue account is not seeded. Run `npm run db:seed`."
    );
  }
  const wallet = await ensureWallet(tx, systemUser.id);
  return wallet.id;
}

async function checkDailyPersonalLimit(
  tx: Tx,
  userId: string,
  additionalUsdEquivalent: Decimal
) {
  const account = await tx.personalAccount.findUnique({ where: { userId } });
  if (!account) return; // business accounts have no fixed limit (spec section 5)

  const wallet = await tx.wallet.findUnique({ where: { userId } });
  if (!wallet) return;

  const since = new Date();
  since.setHours(0, 0, 0, 0);

  const todaysDebits = await tx.ledgerEntry.aggregate({
    where: {
      walletId: wallet.id,
      direction: "DEBIT",
      createdAt: { gte: since }
    },
    _sum: { amount: true }
  });

  // NOTE: this sums raw debit amounts across currencies as a simple
  // approximation. A production deployment should convert each debit
  // to its USD-equivalent at the rate in effect when it occurred.
  const spentToday = new Decimal(todaysDebits._sum.amount ?? 0);
  if (spentToday.add(additionalUsdEquivalent).gt(account.dailyLimitUsdEquivalent)) {
    throw new LedgerError(
      "DAILY_LIMIT_EXCEEDED",
      `This transaction would exceed your daily limit of ${account.dailyLimitUsdEquivalent.toString()}.`
    );
  }
}

export interface TransferParams {
  senderUserId: string;
  recipientAccountNumber: string;
  currencyCode: string;
  amount: Decimal | string | number;
  description?: string;
  idempotencyKey?: string;
  isCrossBorder?: boolean;
}

export interface TransferResult {
  transactionId: string;
  reference: string;
  status: string;
}

/**
 * Sends money from one SawaPay user to another, identified by the
 * recipient's account number. Fully atomic: either every ledger
 * entry is written and both balances update, or nothing happens.
 */
export async function transferFunds(params: TransferParams): Promise<TransferResult> {
  const amount =
    params.amount instanceof Decimal ? params.amount : new Decimal(params.amount);

  if (amount.lte(0)) throw new LedgerError("INVALID_AMOUNT", "Amount must be positive");

  return prisma.$transaction(
    async (tx) => {
      if (params.idempotencyKey) {
        const existing = await tx.transaction.findUnique({
          where: { idempotencyKey: params.idempotencyKey }
        });
        if (existing) {
          return { transactionId: existing.id, reference: existing.reference, status: existing.status };
        }
      }

      const sender = await tx.user.findUnique({ where: { id: params.senderUserId } });
      if (!sender) throw new LedgerError("SENDER_NOT_FOUND", "Sender not found");
      if (sender.status !== "ACTIVE") {
        throw new LedgerError("ACCOUNT_NOT_ACTIVE", "Sender account is not active");
      }

      const recipientAccount = await tx.personalAccount.findUnique({
        where: { accountNumber: params.recipientAccountNumber },
        include: { user: true }
      });
      if (!recipientAccount) {
        throw new LedgerError("RECIPIENT_NOT_FOUND", "Recipient account number not found");
      }
      if (recipientAccount.user.status !== "ACTIVE") {
        throw new LedgerError("RECIPIENT_NOT_ACTIVE", "Recipient account is not active");
      }
      if (recipientAccount.userId === sender.id) {
        throw new LedgerError("INVALID_RECIPIENT", "Cannot send money to yourself");
      }

      const feeKind: FeeKind = params.isCrossBorder ? "CROSS_BORDER_TRANSFER" : "STANDARD_TRANSFER";
      const fee = calculateFee(feeKind, amount);

      await checkDailyPersonalLimit(tx, sender.id, fee.totalDebit);

      const senderWallet = await ensureWallet(tx, sender.id);
      const recipientWallet = await ensureWallet(tx, recipientAccount.userId);
      const revenueWalletId = await getRevenueWalletId(tx);

      const reference = generateTransactionReference();
      const transaction = await tx.transaction.create({
        data: {
          reference,
          idempotencyKey: params.idempotencyKey,
          type: "TRANSFER",
          status: "PROCESSING",
          currencyCode: params.currencyCode,
          amount,
          feeAmount: fee.feeAmount,
          description: params.description,
          senderUserId: sender.id,
          recipientUserId: recipientAccount.userId
        }
      });

      await debitWallet(tx, {
        walletId: senderWallet.id,
        currencyCode: params.currencyCode,
        amount: fee.totalDebit,
        transactionId: transaction.id
      });

      await creditWallet(tx, {
        walletId: recipientWallet.id,
        currencyCode: params.currencyCode,
        amount: fee.recipientAmount,
        transactionId: transaction.id
      });

      if (fee.feeAmount.gt(0)) {
        await creditWallet(tx, {
          walletId: revenueWalletId,
          currencyCode: params.currencyCode,
          amount: fee.feeAmount,
          transactionId: transaction.id
        });
      }

      const completed = await tx.transaction.update({
        where: { id: transaction.id },
        data: { status: "COMPLETED", completedAt: new Date() }
      });

      await writeAuditLog(
        {
          actorType: "user",
          actorId: sender.id,
          action: "transfer.completed",
          targetType: "Transaction",
          targetId: transaction.id,
          metadata: { reference, amount: amount.toString(), currency: params.currencyCode }
        },
        tx
      );

      return { transactionId: completed.id, reference: completed.reference, status: completed.status };
    },
    { isolationLevel: "Serializable" }
  );
}

export interface MerchantPaymentParams {
  payerUserId: string;
  merchantCode: string;
  currencyCode: string;
  amount: Decimal | string | number;
  description?: string;
  idempotencyKey?: string;
}

export async function payMerchant(params: MerchantPaymentParams): Promise<TransferResult> {
  const amount =
    params.amount instanceof Decimal ? params.amount : new Decimal(params.amount);
  if (amount.lte(0)) throw new LedgerError("INVALID_AMOUNT", "Amount must be positive");

  return prisma.$transaction(
    async (tx) => {
      if (params.idempotencyKey) {
        const existing = await tx.transaction.findUnique({
          where: { idempotencyKey: params.idempotencyKey }
        });
        if (existing) {
          return { transactionId: existing.id, reference: existing.reference, status: existing.status };
        }
      }

      const payer = await tx.user.findUnique({ where: { id: params.payerUserId } });
      if (!payer || payer.status !== "ACTIVE") {
        throw new LedgerError("ACCOUNT_NOT_ACTIVE", "Payer account is not active");
      }

      const business = await tx.businessAccount.findUnique({
        where: { merchantCode: params.merchantCode },
        include: { user: true }
      });
      if (!business) throw new LedgerError("MERCHANT_NOT_FOUND", "Merchant not found");
      if (business.user.status !== "ACTIVE") {
        throw new LedgerError("MERCHANT_NOT_ACTIVE", "Merchant account is not active");
      }

      const fee = calculateFee("MERCHANT_PAYMENT", amount);
      await checkDailyPersonalLimit(tx, payer.id, amount);

      const payerWallet = await ensureWallet(tx, payer.id);
      const merchantWallet = await ensureWallet(tx, business.userId);
      const revenueWalletId = await getRevenueWalletId(tx);

      const reference = generateTransactionReference();
      const transaction = await tx.transaction.create({
        data: {
          reference,
          idempotencyKey: params.idempotencyKey,
          type: "MERCHANT_PAYMENT",
          status: "PROCESSING",
          currencyCode: params.currencyCode,
          amount,
          feeAmount: fee.feeAmount,
          description: params.description,
          senderUserId: payer.id,
          merchantAccountId: business.id
        }
      });

      await debitWallet(tx, {
        walletId: payerWallet.id,
        currencyCode: params.currencyCode,
        amount: fee.totalDebit,
        transactionId: transaction.id
      });

      await creditWallet(tx, {
        walletId: merchantWallet.id,
        currencyCode: params.currencyCode,
        amount: fee.recipientAmount,
        transactionId: transaction.id
      });

      if (fee.feeAmount.gt(0)) {
        await creditWallet(tx, {
          walletId: revenueWalletId,
          currencyCode: params.currencyCode,
          amount: fee.feeAmount,
          transactionId: transaction.id
        });
      }

      await tx.merchantPayment.create({
        data: {
          transactionId: transaction.id,
          businessAccountId: business.id,
          payerUserId: payer.id,
          netSettlement: fee.recipientAmount
        }
      });

      const completed = await tx.transaction.update({
        where: { id: transaction.id },
        data: { status: "COMPLETED", completedAt: new Date() }
      });

      await writeAuditLog(
        {
          actorType: "user",
          actorId: payer.id,
          action: "merchant_payment.completed",
          targetType: "Transaction",
          targetId: transaction.id,
          metadata: { reference, merchantCode: params.merchantCode }
        },
        tx
      );

      return { transactionId: completed.id, reference: completed.reference, status: completed.status };
    },
    { isolationLevel: "Serializable" }
  );
}

export async function getWalletBalances(userId: string) {
  const wallet = await prisma.wallet.findUnique({
    where: { userId },
    include: { balances: { include: { currency: true } } }
  });
  return wallet?.balances ?? [];
}

export { debitWallet, creditWallet, getOrCreateBalanceRow };