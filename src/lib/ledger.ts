import { Decimal } from "@prisma/client/runtime/library";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { generateTransactionReference } from "@/lib/accountNumber";
import { calculateFee, type FeeKind } from "@/lib/fees";
import { writeAuditLog } from "@/lib/audit";
import { normalizeMoney, positiveMoney } from "@/lib/core/money";
import { resolvePaymentIdentity } from "@/lib/identity/paymentIdentity";
import { LedgerError } from "@/lib/financial/errors";
import {
  ensureWallet,
  getOrCreateBalanceRow,
  debitAvailable,
  creditAvailable
} from "@/lib/financial/walletEngine";
import {
  getRevenueAccount,
  getUserWalletLiabilityAccount,
  postJournal
} from "@/lib/financial/generalLedger";

type Tx = Prisma.TransactionClient;

export const SYSTEM_REVENUE_USER_EMAIL = "revenue@sawapay.internal";

interface NormalizedFee {
  feeAmount: Decimal;
  totalDebit: Decimal;
  recipientAmount: Decimal;
}

function normalizedFee(
  kind: FeeKind,
  amount: Decimal,
  currencyCode: string
): NormalizedFee {
  const raw = calculateFee(kind, amount);
  const feeAmount = normalizeMoney(raw.feeAmount, currencyCode);

  if (kind === "MERCHANT_PAYMENT") {
    const recipientAmount = amount.sub(feeAmount);
    if (recipientAmount.lte(0)) {
      throw new LedgerError("INVALID_FEE", "Fee cannot consume the entire payment.");
    }
    return { feeAmount, totalDebit: amount, recipientAmount };
  }

  return {
    feeAmount,
    totalDebit: amount.add(feeAmount),
    recipientAmount: amount
  };
}

async function getRevenueWalletId(tx: Tx): Promise<string> {
  const systemUser = await tx.user.findUnique({ where: { email: SYSTEM_REVENUE_USER_EMAIL } });
  if (!systemUser) {
    throw new LedgerError(
      "REVENUE_ACCOUNT_MISSING",
      "SawaPay revenue account is not seeded. Run npm run db:seed."
    );
  }
  return (await ensureWallet(tx, systemUser.id)).id;
}

async function toUsdEquivalent(
  tx: Tx,
  amount: Decimal,
  currencyCode: string
): Promise<Decimal> {
  if (currencyCode === "USD") return normalizeMoney(amount, "USD");

  const direct = await tx.exchangeRate.findFirst({
    where: {
      baseCurrencyCode: currencyCode,
      quoteCurrencyCode: "USD",
      isActive: true
    },
    orderBy: { createdAt: "desc" }
  });

  if (direct) {
    const rate = Decimal.max(direct.buyRate, direct.sellRate);
    return normalizeMoney(amount.mul(rate), "USD");
  }

  const inverse = await tx.exchangeRate.findFirst({
    where: {
      baseCurrencyCode: "USD",
      quoteCurrencyCode: currencyCode,
      isActive: true
    },
    orderBy: { createdAt: "desc" }
  });

  if (inverse) {
    const denominator = Decimal.min(inverse.buyRate, inverse.sellRate);
    if (denominator.lte(0)) {
      throw new LedgerError("LIMIT_RATE_UNAVAILABLE", "A valid USD limit conversion rate is unavailable.");
    }
    return normalizeMoney(amount.div(denominator), "USD");
  }

  throw new LedgerError(
    "LIMIT_RATE_UNAVAILABLE",
    "A USD conversion rate is required before this personal-account transaction can be processed."
  );
}

export async function checkDailyPersonalLimit(
  tx: Tx,
  userId: string,
  additionalAmount: Decimal,
  currencyCode: string
): Promise<Decimal | null> {
  const account = await tx.personalAccount.findUnique({ where: { userId } });
  if (!account) return null;

  const additionalUsd = await toUsdEquivalent(tx, additionalAmount, currencyCode);
  const since = new Date();
  since.setHours(0, 0, 0, 0);

  const used = await tx.transaction.aggregate({
    where: {
      senderUserId: userId,
      status: { in: ["PENDING", "PROCESSING", "COMPLETED"] },
      createdAt: { gte: since }
    },
    _sum: { usdEquivalentAmount: true }
  });

  const spentToday = new Decimal(used._sum.usdEquivalentAmount ?? 0);
  if (spentToday.add(additionalUsd).gt(account.dailyLimitUsdEquivalent)) {
    throw new LedgerError(
      "DAILY_LIMIT_EXCEEDED",
      "This transaction would exceed your daily personal-account limit."
    );
  }

  return additionalUsd;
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

export async function transferFunds(params: TransferParams): Promise<TransferResult> {
  const amount = positiveMoney(params.amount, params.currencyCode);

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
      if (!sender || sender.status !== "ACTIVE") {
        throw new LedgerError("ACCOUNT_NOT_ACTIVE", "Sender account is not active.");
      }

      const recipient = await resolvePaymentIdentity(params.recipientAccountNumber, tx);
      if (recipient.kind !== "PERSONAL") {
        throw new LedgerError("INVALID_RECIPIENT", "Use merchant payment for an SPM merchant code.");
      }
      if (recipient.userId === sender.id) {
        throw new LedgerError("INVALID_RECIPIENT", "Cannot send money to yourself.");
      }

      const feeKind: FeeKind = params.isCrossBorder
        ? "CROSS_BORDER_TRANSFER"
        : "STANDARD_TRANSFER";
      const fee = normalizedFee(feeKind, amount, params.currencyCode);
      const usdEquivalentAmount = await checkDailyPersonalLimit(
        tx,
        sender.id,
        fee.totalDebit,
        params.currencyCode
      );

      const senderWallet = await ensureWallet(tx, sender.id);
      const recipientWallet = await ensureWallet(tx, recipient.userId);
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
          usdEquivalentAmount,
          description: params.description,
          senderUserId: sender.id,
          recipientUserId: recipient.userId
        }
      });

      await debitAvailable(tx, {
        walletId: senderWallet.id,
        currencyCode: params.currencyCode,
        amount: fee.totalDebit,
        transactionId: transaction.id
      });
      await creditAvailable(tx, {
        walletId: recipientWallet.id,
        currencyCode: params.currencyCode,
        amount: fee.recipientAmount,
        transactionId: transaction.id
      });
      if (fee.feeAmount.gt(0)) {
        await creditAvailable(tx, {
          walletId: revenueWalletId,
          currencyCode: params.currencyCode,
          amount: fee.feeAmount,
          transactionId: transaction.id
        });
      }

      const senderLiability = await getUserWalletLiabilityAccount(tx, sender.id, params.currencyCode);
      const recipientLiability = await getUserWalletLiabilityAccount(tx, recipient.userId, params.currencyCode);
      const revenue = fee.feeAmount.gt(0)
        ? await getRevenueAccount(tx, params.currencyCode)
        : null;

      await postJournal(tx, {
        transactionId: transaction.id,
        description: "SawaPay wallet transfer",
        metadata: { reference, feeKind },
        lines: [
          { ledgerAccountId: senderLiability.id, direction: "DEBIT", amount: fee.totalDebit },
          { ledgerAccountId: recipientLiability.id, direction: "CREDIT", amount: fee.recipientAmount },
          ...(revenue
            ? [{ ledgerAccountId: revenue.id, direction: "CREDIT" as const, amount: fee.feeAmount }]
            : [])
        ]
      });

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
  const amount = positiveMoney(params.amount, params.currencyCode);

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
        throw new LedgerError("ACCOUNT_NOT_ACTIVE", "Payer account is not active.");
      }

      const merchant = await resolvePaymentIdentity(params.merchantCode, tx);
      if (merchant.kind !== "BUSINESS") {
        throw new LedgerError("MERCHANT_NOT_FOUND", "Merchant code was not found.");
      }
      if (merchant.userId === payer.id) {
        throw new LedgerError("INVALID_MERCHANT", "You cannot pay your own business account.");
      }

      const fee = normalizedFee("MERCHANT_PAYMENT", amount, params.currencyCode);
      const usdEquivalentAmount = await checkDailyPersonalLimit(
        tx,
        payer.id,
        fee.totalDebit,
        params.currencyCode
      );

      const payerWallet = await ensureWallet(tx, payer.id);
      const merchantWallet = await ensureWallet(tx, merchant.userId);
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
          usdEquivalentAmount,
          description: params.description,
          senderUserId: payer.id,
          merchantAccountId: merchant.businessAccountId
        }
      });

      await debitAvailable(tx, {
        walletId: payerWallet.id,
        currencyCode: params.currencyCode,
        amount: fee.totalDebit,
        transactionId: transaction.id
      });
      await creditAvailable(tx, {
        walletId: merchantWallet.id,
        currencyCode: params.currencyCode,
        amount: fee.recipientAmount,
        transactionId: transaction.id
      });
      if (fee.feeAmount.gt(0)) {
        await creditAvailable(tx, {
          walletId: revenueWalletId,
          currencyCode: params.currencyCode,
          amount: fee.feeAmount,
          transactionId: transaction.id
        });
      }

      const payerLiability = await getUserWalletLiabilityAccount(tx, payer.id, params.currencyCode);
      const merchantLiability = await getUserWalletLiabilityAccount(tx, merchant.userId, params.currencyCode);
      const revenue = fee.feeAmount.gt(0)
        ? await getRevenueAccount(tx, params.currencyCode)
        : null;

      await postJournal(tx, {
        transactionId: transaction.id,
        description: "SawaPay merchant payment",
        metadata: { reference, merchantCode: merchant.identifier },
        lines: [
          { ledgerAccountId: payerLiability.id, direction: "DEBIT", amount: fee.totalDebit },
          { ledgerAccountId: merchantLiability.id, direction: "CREDIT", amount: fee.recipientAmount },
          ...(revenue
            ? [{ ledgerAccountId: revenue.id, direction: "CREDIT" as const, amount: fee.feeAmount }]
            : [])
        ]
      });

      await tx.merchantPayment.create({
        data: {
          transactionId: transaction.id,
          businessAccountId: merchant.businessAccountId,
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
          metadata: { reference, merchantCode: merchant.identifier }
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
    include: { balances: { include: { currency: true }, orderBy: { currencyCode: "asc" } } }
  });
  return wallet?.balances ?? [];
}

export {
  LedgerError,
  ensureWallet,
  getOrCreateBalanceRow,
  debitAvailable as debitWallet,
  creditAvailable as creditWallet
};
