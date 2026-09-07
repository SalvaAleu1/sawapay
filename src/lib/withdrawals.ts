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
import { positiveMoney } from "@/lib/core/money";
import {
  getPayoutClearingAccount,
  getRevenueAccount,
  getUserWalletLiabilityAccount,
  postJournal,
  reversePostedJournalsForTransaction
} from "@/lib/financial/generalLedger";
import {
  applyPricingCharge,
  calculatePricingQuote,
  persistPricingQuote
} from "@/lib/pricing/engine";
import { assessTransactionRisk } from "@/lib/risk/engine";
import {
  persistRoutingDecision,
  selectPaymentRoute
} from "@/lib/routing/router";
import { writeAuditLog } from "@/lib/audit";
import {
  createBankPayoutInstruction,
  maskBankAccount
} from "@/lib/bank/instructions";

export interface InitiateWithdrawalParams {
  userId: string;
  amount: Decimal | string | number;
  currencyCode: string;
  channel: "mobile_money_vendor" | "bank" | "agent";
  destinationDetail: string;
  providerKey?: string;
  beneficiaryName?: string;
  bankName?: string;
  bankCode?: string;
  idempotencyKey?: string;
}

function assertRiskAllowed(action: "ALLOW" | "REVIEW" | "BLOCK") {
  if (action === "BLOCK") {
    throw new LedgerError("RISK_BLOCKED", "This withdrawal was blocked by SawaPay risk controls.");
  }
  if (action === "REVIEW") {
    throw new LedgerError(
      "RISK_REVIEW_REQUIRED",
      "This withdrawal requires a SawaPay compliance review before it can proceed."
    );
  }
}

export async function initiateWithdrawal(params: InitiateWithdrawalParams) {
  const amount = positiveMoney(params.amount, params.currencyCode);
  const reference = generateTransactionReference();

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

  const user = await prisma.user.findUnique({ where: { id: params.userId } });
  if (!user || user.status !== "ACTIVE") {
    throw new LedgerError("ACCOUNT_NOT_ACTIVE", "Account is not active.");
  }

  const risk = await assessTransactionRisk({
    userId: user.id,
    operation: "WITHDRAWAL",
    amount,
    currencyCode: params.currencyCode
  });
  assertRiskAllowed(risk.action);

  const requiresExternalRoute = params.channel === "mobile_money_vendor";

  const routeSelection = requiresExternalRoute
    ? await selectPaymentRoute({
        flow: "PAYOUT",
        currencyCode: params.currencyCode,
        amount,
        countryCode: user.countryCode,
        preferredProviderKey: params.providerKey
      })
    : null;

  const result = await prisma.$transaction(
    async (tx) => {
      if (params.idempotencyKey) {
        const existing = await tx.transaction.findUnique({
          where: { idempotencyKey: params.idempotencyKey }
        });
        if (existing) return { transaction: existing, alreadyExisted: true };
      }

      const currentUser = await tx.user.findUnique({ where: { id: user.id } });
      if (!currentUser || currentUser.status !== "ACTIVE") {
        throw new LedgerError("ACCOUNT_NOT_ACTIVE", "Account is not active.");
      }

      const quote = await calculatePricingQuote(tx, {
        operation: "WITHDRAWAL",
        currencyCode: params.currencyCode,
        amount,
        countryCode: currentUser.countryCode,
        providerKey: routeSelection?.ranked.route.providerConfig.key,
        route: routeSelection?.ranked.route,
        riskScore: risk.score
      });
      const charge = applyPricingCharge(quote);

      if (quote.chargeMode !== "SENDER_ADDED") {
        throw new LedgerError(
          "PRICING_CONFIGURATION_ERROR",
          "Withdrawal pricing must charge fees in addition to the withdrawal principal."
        );
      }

      const usdEquivalentAmount = await checkDailyPersonalLimit(
        tx,
        currentUser.id,
        charge.totalDebit,
        params.currencyCode
      );

      const wallet = await ensureWallet(tx, currentUser.id);
      const systemUser = await tx.user.findUnique({
        where: { email: SYSTEM_REVENUE_USER_EMAIL }
      });
      if (!systemUser) {
        throw new LedgerError("REVENUE_ACCOUNT_MISSING", "Revenue account not seeded.");
      }
      const revenueWallet = await ensureWallet(tx, systemUser.id);

      const transaction = await tx.transaction.create({
        data: {
          reference,
          idempotencyKey: params.idempotencyKey,
          type: "WITHDRAWAL",
          status: "PENDING",
          currencyCode: params.currencyCode,
          amount,
          feeAmount: quote.feeAmount,
          usdEquivalentAmount,
          senderUserId: currentUser.id,
          providerKind: routeSelection?.ranked.route.providerConfig.kind
        }
      });

      await persistPricingQuote(tx, transaction.id, quote);
      await tx.riskDecision.update({
        where: { id: risk.decisionId },
        data: { transactionId: transaction.id }
      });

      await debitWallet(tx, {
        walletId: wallet.id,
        currencyCode: params.currencyCode,
        amount: charge.totalDebit,
        transactionId: transaction.id
      });

      if (quote.feeAmount.gt(0)) {
        await creditWallet(tx, {
          walletId: revenueWallet.id,
          currencyCode: params.currencyCode,
          amount: quote.feeAmount,
          transactionId: transaction.id
        });
      }

      const customerLiability = await getUserWalletLiabilityAccount(
        tx,
        currentUser.id,
        params.currencyCode
      );
      const payoutClearing = await getPayoutClearingAccount(tx, params.currencyCode);
      const revenue =
        quote.feeAmount.gt(0)
          ? await getRevenueAccount(tx, params.currencyCode)
          : null;

      await postJournal(tx, {
        transactionId: transaction.id,
        description: "Withdrawal initiated",
        metadata: {
          channel: params.channel,
          pricingRuleId: quote.pricingRuleId,
          riskDecisionId: risk.decisionId,
          providerKey: routeSelection?.ranked.route.providerConfig.key ?? null
        },
        lines: [
          {
            ledgerAccountId: customerLiability.id,
            direction: "DEBIT",
            amount: charge.totalDebit
          },
          {
            ledgerAccountId: payoutClearing.id,
            direction: "CREDIT",
            amount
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

      if (routeSelection) {
        await tx.providerMovement.create({
          data: {
            transactionId: transaction.id,
            providerKey: routeSelection.ranked.route.providerConfig.key,
            flow: "PAYOUT",
            requestReference: reference,
            status: "PENDING"
          }
        });
      }

      if (params.channel === "bank") {
        if (!params.beneficiaryName || !params.bankName) {
          throw new LedgerError(
            "BANK_PAYOUT_DETAILS_REQUIRED",
            "Beneficiary and bank details are required for bank withdrawals."
          );
        }
        await createBankPayoutInstruction(tx, {
          transactionId: transaction.id,
          beneficiaryName: params.beneficiaryName,
          accountNumber: params.destinationDetail,
          bankName: params.bankName,
          bankCode: params.bankCode
        });
      }

      await tx.withdrawal.create({
        data: {
          transactionId: transaction.id,
          userId: currentUser.id,
          channel: params.channel,
          destinationDetail:
            params.channel === "bank"
              ? maskBankAccount(params.destinationDetail)
              : params.destinationDetail,
          providerKind: routeSelection?.ranked.route.providerConfig.kind,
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

  if (routeSelection) {
    await persistRoutingDecision(result.transaction.id, routeSelection.ranked);

    try {
      const payoutResult = await routeSelection.provider.initiatePayout({
        amount: amount.toString(),
        currencyCode: params.currencyCode,
        recipientMsisdnOrAccount: params.destinationDetail,
        reference
      });

      await prisma.$transaction(async (tx) => {
        await tx.transaction.update({
          where: { id: result.transaction.id },
          data: {
            providerReference: payoutResult.providerReference,
            providerKind: routeSelection.ranked.route.providerConfig.kind
          }
        });
        await tx.withdrawal.update({
          where: { transactionId: result.transaction.id },
          data: {
            providerReference: payoutResult.providerReference,
            providerKind: routeSelection.ranked.route.providerConfig.kind
          }
        });
        await tx.providerMovement.update({
          where: { transactionId: result.transaction.id },
          data: {
            providerReference: payoutResult.providerReference,
            providerStatus: "PENDING",
            status: "PENDING",
            rawResponse: payoutResult.raw ? JSON.parse(JSON.stringify(payoutResult.raw)) : undefined
          }
        });
      });
    } catch (error) {
      const reason =
        error instanceof Error ? error.message : "Payout provider failed to accept the request.";
      await reverseWithdrawal(result.transaction.id, reason);
      throw error;
    }
  }

  return {
    transactionId: result.transaction.id,
    reference: result.transaction.reference,
    status: "PENDING" as const
  };
}

export async function completeWithdrawal(
  transactionId: string,
  providerReference?: string
) {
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
      data: {
        status: "COMPLETED",
        completedAt: new Date(),
        providerReference: providerReference ?? existing.providerReference
      }
    });
    await tx.withdrawal.update({
      where: { transactionId },
      data: {
        status: "COMPLETED",
        providerReference
      }
    });
    await tx.providerMovement.updateMany({
      where: { transactionId },
      data: {
        status: "COMPLETED",
        providerStatus: "SUCCESSFUL",
        providerReference: providerReference ?? existing.providerReference,
        lastPolledAt: new Date()
      }
    });
    await writeAuditLog(
      {
        actorType: "system",
        action: "withdrawal.completed",
        targetType: "Transaction",
        targetId: transactionId
      },
      tx
    );
    return transaction;
  });
}

export async function reverseWithdrawal(transactionId: string, reason: string) {
  return prisma.$transaction(
    async (tx) => {
      const transaction = await tx.transaction.findUniqueOrThrow({
        where: { id: transactionId }
      });
      if (transaction.status === "REVERSED") return transaction;
      if (transaction.status === "COMPLETED") {
        throw new LedgerError(
          "INVALID_STATE",
          "A completed withdrawal requires a settlement reversal workflow."
        );
      }
      if (!transaction.senderUserId) {
        throw new LedgerError("INVALID_STATE", "Withdrawal has no sender.");
      }

      const amount = positiveMoney(transaction.amount, transaction.currencyCode);
      const feeAmount = new Decimal(transaction.feeAmount);
      const totalToRefund = amount.add(feeAmount);

      const wallet = await ensureWallet(tx, transaction.senderUserId);
      await creditWallet(tx, {
        walletId: wallet.id,
        currencyCode: transaction.currencyCode,
        amount: totalToRefund,
        transactionId: transaction.id
      });

      if (feeAmount.gt(0)) {
        const systemUser = await tx.user.findUnique({
          where: { email: SYSTEM_REVENUE_USER_EMAIL }
        });
        if (!systemUser) {
          throw new LedgerError("REVENUE_ACCOUNT_MISSING", "Revenue account not seeded.");
        }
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
      await tx.providerMovement.updateMany({
        where: { transactionId },
        data: { status: "FAILED", providerStatus: "FAILED" }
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
