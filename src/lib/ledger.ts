import { Decimal } from "@prisma/client/runtime/library";
import type { Prisma, PricingOperation } from "@prisma/client";
import { prisma } from "@/lib/db";
import { generateTransactionReference } from "@/lib/accountNumber";
import { writeAuditLog } from "@/lib/audit";
import { positiveMoney } from "@/lib/core/money";
import { resolvePaymentIdentity } from "@/lib/identity/paymentIdentity";
import { LedgerError } from "@/lib/financial/errors";
import { toUsdEquivalent } from "@/lib/financial/usd";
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
import {
  applyPricingCharge,
  calculatePricingQuote,
  persistPricingQuote
} from "@/lib/pricing/engine";
import { assessTransactionRisk } from "@/lib/risk/engine";

type Tx = Prisma.TransactionClient;

export const SYSTEM_REVENUE_USER_EMAIL = "revenue@sawapay.internal";

async function getRevenueWalletId(tx: Tx): Promise<string> {
  const systemUser = await tx.user.findUnique({
    where: { email: SYSTEM_REVENUE_USER_EMAIL }
  });
  if (!systemUser) {
    throw new LedgerError(
      "REVENUE_ACCOUNT_MISSING",
      "SawaPay revenue account is not seeded."
    );
  }
  return (await ensureWallet(tx, systemUser.id)).id;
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

function assertRiskAllowed(action: "ALLOW" | "REVIEW" | "BLOCK") {
  if (action === "BLOCK") {
    throw new LedgerError(
      "RISK_BLOCKED",
      "This transaction was blocked by SawaPay risk controls."
    );
  }
  if (action === "REVIEW") {
    throw new LedgerError(
      "RISK_REVIEW_REQUIRED",
      "This transaction requires a SawaPay compliance review before it can proceed."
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
  isCrossBorder?: boolean; // compatibility hint only; verified country data wins
}

export interface TransferResult {
  transactionId: string;
  reference: string;
  status: string;
}

export async function transferFunds(params: TransferParams): Promise<TransferResult> {
  const amount = positiveMoney(params.amount, params.currencyCode);

  if (params.idempotencyKey) {
    const existing = await prisma.transaction.findUnique({
      where: { idempotencyKey: params.idempotencyKey }
    });
    if (existing) {
      return {
        transactionId: existing.id,
        reference: existing.reference,
        status: existing.status
      };
    }
  }

  const preflight = await prisma.$transaction(async (tx) => {
    const sender = await tx.user.findUnique({
      where: { id: params.senderUserId },
      include: { personalAccount: true, businessAccount: true }
    });
    if (!sender || sender.status !== "ACTIVE") {
      throw new LedgerError("ACCOUNT_NOT_ACTIVE", "Sender account is not active.");
    }

    const recipient = await resolvePaymentIdentity(params.recipientAccountNumber, tx);
    if (recipient.kind !== "PERSONAL") {
      throw new LedgerError(
        "INVALID_RECIPIENT",
        "Use merchant payment for an SPM merchant code."
      );
    }
    if (recipient.userId === sender.id) {
      throw new LedgerError("INVALID_RECIPIENT", "Cannot send money to yourself.");
    }

    if (!sender.countryCode || !recipient.countryCode) {
      throw new LedgerError(
        "COUNTRY_DATA_REQUIRED",
        "Verified country information is required before sending money."
      );
    }
    const senderIdentifier =
      sender.personalAccount?.accountNumber ?? sender.businessAccount?.merchantCode;
    if (!senderIdentifier) {
      throw new LedgerError(
        "PAYMENT_IDENTITY_REQUIRED",
        "Sender does not yet have a verified SawaPay payment identifier."
      );
    }

    const crossBorder = sender.countryCode !== recipient.countryCode;

    return {
      senderCountryCode: sender.countryCode,
      senderIdentifier,
      recipient,
      classification: crossBorder ? "CROSS_BORDER" as const : "DOMESTIC" as const,
      operation: (crossBorder
        ? "CROSS_BORDER_TRANSFER"
        : "STANDARD_TRANSFER") as PricingOperation
    };
  });

  const risk = await assessTransactionRisk({
    userId: params.senderUserId,
    operation: preflight.operation,
    amount,
    currencyCode: params.currencyCode
  });
  assertRiskAllowed(risk.action);

  return prisma.$transaction(
    async (tx) => {
      if (params.idempotencyKey) {
        const existing = await tx.transaction.findUnique({
          where: { idempotencyKey: params.idempotencyKey }
        });
        if (existing) {
          return {
            transactionId: existing.id,
            reference: existing.reference,
            status: existing.status
          };
        }
      }

      const sender = await tx.user.findUnique({
        where: { id: params.senderUserId },
        include: { personalAccount: true, businessAccount: true }
      });
      if (!sender || sender.status !== "ACTIVE") {
        throw new LedgerError("ACCOUNT_NOT_ACTIVE", "Sender account is not active.");
      }

      const recipient = await resolvePaymentIdentity(params.recipientAccountNumber, tx);
      if (recipient.kind !== "PERSONAL" || recipient.userId !== preflight.recipient.userId) {
        throw new LedgerError("RECIPIENT_CHANGED", "Recipient identity changed during processing.");
      }

      const quote = await calculatePricingQuote(tx, {
        operation: preflight.operation,
        currencyCode: params.currencyCode,
        amount,
        countryCode: sender.countryCode,
        riskScore: risk.score
      });
      const charge = applyPricingCharge(quote);
      const usdEquivalentAmount = await checkDailyPersonalLimit(
        tx,
        sender.id,
        charge.totalDebit,
        params.currencyCode
      );

      const senderWallet = await ensureWallet(tx, sender.id);
      const recipientWallet = await ensureWallet(tx, recipient.userId);
      const revenueWalletId =
        quote.feeAmount.gt(0) ? await getRevenueWalletId(tx) : null;

      const reference = generateTransactionReference();
      const transaction = await tx.transaction.create({
        data: {
          reference,
          idempotencyKey: params.idempotencyKey,
          type: "TRANSFER",
          status: "PROCESSING",
          currencyCode: params.currencyCode,
          amount,
          feeAmount: quote.feeAmount,
          usdEquivalentAmount,
          description: params.description,
          senderUserId: sender.id,
          recipientUserId: recipient.userId
        }
      });

      await tx.internalTransfer.create({
        data: {
          transactionId: transaction.id,
          senderIdentifierSnapshot: preflight.senderIdentifier,
          recipientIdentifierSnapshot: recipient.identifier,
          classification: preflight.classification,
          senderCountryCode: preflight.senderCountryCode,
          recipientCountryCode: recipient.countryCode!
        }
      });

      await persistPricingQuote(tx, transaction.id, quote);
      await tx.riskDecision.update({
        where: { id: risk.decisionId },
        data: { transactionId: transaction.id }
      });

      await debitAvailable(tx, {
        walletId: senderWallet.id,
        currencyCode: params.currencyCode,
        amount: charge.totalDebit,
        transactionId: transaction.id
      });
      await creditAvailable(tx, {
        walletId: recipientWallet.id,
        currencyCode: params.currencyCode,
        amount: charge.recipientAmount,
        transactionId: transaction.id
      });
      if (revenueWalletId && quote.feeAmount.gt(0)) {
        await creditAvailable(tx, {
          walletId: revenueWalletId,
          currencyCode: params.currencyCode,
          amount: quote.feeAmount,
          transactionId: transaction.id
        });
      }

      const senderLiability = await getUserWalletLiabilityAccount(
        tx,
        sender.id,
        params.currencyCode
      );
      const recipientLiability = await getUserWalletLiabilityAccount(
        tx,
        recipient.userId,
        params.currencyCode
      );
      const revenue =
        quote.feeAmount.gt(0)
          ? await getRevenueAccount(tx, params.currencyCode)
          : null;

      await postJournal(tx, {
        transactionId: transaction.id,
        description: "SawaPay wallet transfer",
        metadata: {
          reference,
          pricingRuleId: quote.pricingRuleId,
          riskDecisionId: risk.decisionId,
          operation: preflight.operation,
          classification: preflight.classification
        },
        lines: [
          {
            ledgerAccountId: senderLiability.id,
            direction: "DEBIT",
            amount: charge.totalDebit
          },
          {
            ledgerAccountId: recipientLiability.id,
            direction: "CREDIT",
            amount: charge.recipientAmount
          },
          ...(revenue
            ? [
                {
                  ledgerAccountId: revenue.id,
                  direction: "CREDIT" as const,
                  amount: quote.feeAmount
                }
              ]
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
          metadata: {
            reference,
            operation: preflight.operation,
            amount: amount.toString(),
            currency: params.currencyCode,
            feeAmount: quote.feeAmount.toString(),
            effectiveFeeBps: quote.effectiveFeeBps,
            riskScore: risk.score
          }
        },
        tx
      );

      return {
        transactionId: completed.id,
        reference: completed.reference,
        status: completed.status
      };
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

  if (params.idempotencyKey) {
    const existing = await prisma.transaction.findUnique({
      where: { idempotencyKey: params.idempotencyKey }
    });
    if (existing) {
      return {
        transactionId: existing.id,
        reference: existing.reference,
        status: existing.status
      };
    }
  }

  const risk = await assessTransactionRisk({
    userId: params.payerUserId,
    operation: "MERCHANT_PAYMENT",
    amount,
    currencyCode: params.currencyCode
  });
  assertRiskAllowed(risk.action);

  return prisma.$transaction(
    async (tx) => {
      if (params.idempotencyKey) {
        const existing = await tx.transaction.findUnique({
          where: { idempotencyKey: params.idempotencyKey }
        });
        if (existing) {
          return {
            transactionId: existing.id,
            reference: existing.reference,
            status: existing.status
          };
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

      const quote = await calculatePricingQuote(tx, {
        operation: "MERCHANT_PAYMENT",
        currencyCode: params.currencyCode,
        amount,
        countryCode: merchant.countryCode,
        riskScore: risk.score
      });
      const charge = applyPricingCharge(quote);
      const usdEquivalentAmount = await checkDailyPersonalLimit(
        tx,
        payer.id,
        charge.totalDebit,
        params.currencyCode
      );

      const payerWallet = await ensureWallet(tx, payer.id);
      const merchantWallet = await ensureWallet(tx, merchant.userId);
      const revenueWalletId =
        quote.feeAmount.gt(0) ? await getRevenueWalletId(tx) : null;

      const reference = generateTransactionReference();
      const transaction = await tx.transaction.create({
        data: {
          reference,
          idempotencyKey: params.idempotencyKey,
          type: "MERCHANT_PAYMENT",
          status: "PROCESSING",
          currencyCode: params.currencyCode,
          amount,
          feeAmount: quote.feeAmount,
          usdEquivalentAmount,
          description: params.description,
          senderUserId: payer.id,
          merchantAccountId: merchant.businessAccountId
        }
      });

      await persistPricingQuote(tx, transaction.id, quote);
      await tx.riskDecision.update({
        where: { id: risk.decisionId },
        data: { transactionId: transaction.id }
      });

      await debitAvailable(tx, {
        walletId: payerWallet.id,
        currencyCode: params.currencyCode,
        amount: charge.totalDebit,
        transactionId: transaction.id
      });
      await creditAvailable(tx, {
        walletId: merchantWallet.id,
        currencyCode: params.currencyCode,
        amount: charge.recipientAmount,
        transactionId: transaction.id
      });
      if (revenueWalletId && quote.feeAmount.gt(0)) {
        await creditAvailable(tx, {
          walletId: revenueWalletId,
          currencyCode: params.currencyCode,
          amount: quote.feeAmount,
          transactionId: transaction.id
        });
      }

      const payerLiability = await getUserWalletLiabilityAccount(
        tx,
        payer.id,
        params.currencyCode
      );
      const merchantLiability = await getUserWalletLiabilityAccount(
        tx,
        merchant.userId,
        params.currencyCode
      );
      const revenue =
        quote.feeAmount.gt(0)
          ? await getRevenueAccount(tx, params.currencyCode)
          : null;

      await postJournal(tx, {
        transactionId: transaction.id,
        description: "SawaPay merchant payment",
        metadata: {
          reference,
          merchantCode: merchant.identifier,
          pricingRuleId: quote.pricingRuleId,
          riskDecisionId: risk.decisionId
        },
        lines: [
          {
            ledgerAccountId: payerLiability.id,
            direction: "DEBIT",
            amount: charge.totalDebit
          },
          {
            ledgerAccountId: merchantLiability.id,
            direction: "CREDIT",
            amount: charge.recipientAmount
          },
          ...(revenue
            ? [
                {
                  ledgerAccountId: revenue.id,
                  direction: "CREDIT" as const,
                  amount: quote.feeAmount
                }
              ]
            : [])
        ]
      });

      await tx.merchantPayment.create({
        data: {
          transactionId: transaction.id,
          businessAccountId: merchant.businessAccountId,
          payerUserId: payer.id,
          netSettlement: charge.recipientAmount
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
          metadata: {
            reference,
            merchantCode: merchant.identifier,
            feeAmount: quote.feeAmount.toString(),
            effectiveFeeBps: quote.effectiveFeeBps,
            riskScore: risk.score
          }
        },
        tx
      );

      return {
        transactionId: completed.id,
        reference: completed.reference,
        status: completed.status
      };
    },
    { isolationLevel: "Serializable" }
  );
}

export async function getWalletBalances(userId: string) {
  const wallet = await prisma.wallet.findUnique({
    where: { userId },
    include: {
      balances: {
        include: { currency: true },
        orderBy: { currencyCode: "asc" }
      }
    }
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
