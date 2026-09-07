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
import { assessTransactionRisk } from "@/lib/risk/engine";
import {
  persistRoutingDecision,
  selectPaymentRoute
} from "@/lib/routing/router";
import { writeAuditLog } from "@/lib/audit";
import { createBankFundingInstruction } from "@/lib/bank/instructions";

export interface InitiateDepositParams {
  userId: string;
  amount: Decimal | string | number;
  currencyCode: string;
  channel: "mobile_money" | "bank" | "other";
  providerKey?: string;
  payerMsisdnOrAccount?: string;
}

function assertRiskAllowed(action: "ALLOW" | "REVIEW" | "BLOCK") {
  if (action === "BLOCK") {
    throw new LedgerError("RISK_BLOCKED", "This deposit was blocked by SawaPay risk controls.");
  }
  if (action === "REVIEW") {
    throw new LedgerError(
      "RISK_REVIEW_REQUIRED",
      "This deposit requires a SawaPay compliance review before it can proceed."
    );
  }
}

export async function initiateDeposit(params: InitiateDepositParams) {
  const amount = positiveMoney(params.amount, params.currencyCode);
  const reference = generateTransactionReference();

  const user = await prisma.user.findUnique({ where: { id: params.userId } });
  if (!user || user.status !== "ACTIVE") {
    throw new LedgerError(
      "ACCOUNT_NOT_ACTIVE",
      "Complete account verification before adding money."
    );
  }

  const risk = await assessTransactionRisk({
    userId: user.id,
    operation: "DEPOSIT",
    amount,
    currencyCode: params.currencyCode
  });
  assertRiskAllowed(risk.action);

  const routeSelection =
    params.channel === "mobile_money"
      ? await selectPaymentRoute({
          flow: "COLLECTION",
          currencyCode: params.currencyCode,
          amount,
          countryCode: user.countryCode,
          preferredProviderKey: params.providerKey
        })
      : null;

  const created = await prisma.$transaction(
    async (tx) => {
      const currentUser = await tx.user.findUnique({ where: { id: user.id } });
      if (!currentUser || currentUser.status !== "ACTIVE") {
        throw new LedgerError(
          "ACCOUNT_NOT_ACTIVE",
          "Complete account verification before adding money."
        );
      }

      const wallet = await ensureWallet(tx, currentUser.id);
      const transaction = await tx.transaction.create({
        data: {
          reference,
          type: "DEPOSIT",
          status: "PENDING",
          currencyCode: params.currencyCode,
          amount,
          recipientUserId: currentUser.id,
          providerKind: routeSelection?.ranked.route.providerConfig.kind
        }
      });

      await tx.riskDecision.update({
        where: { id: risk.decisionId },
        data: { transactionId: transaction.id }
      });

      if (routeSelection) {
        await tx.providerMovement.create({
          data: {
            transactionId: transaction.id,
            providerKey: routeSelection.ranked.route.providerConfig.key,
            flow: "COLLECTION",
            requestReference: reference,
            status: "PENDING"
          }
        });
      }

      const bankInstruction =
        params.channel === "bank"
          ? await createBankFundingInstruction(tx, {
              transactionId: transaction.id,
              amount,
              currencyCode: params.currencyCode,
              countryCode:
                currentUser.countryCode ??
                (() => {
                  throw new LedgerError(
                    "COUNTRY_DATA_REQUIRED",
                    "Verified country information is required for bank funding."
                  );
                })()
            })
          : null;

      const deposit = await tx.deposit.create({
        data: {
          transactionId: transaction.id,
          userId: currentUser.id,
          channel: params.channel,
          providerKind: routeSelection?.ranked.route.providerConfig.kind,
          status: "PENDING"
        }
      });

      await increasePending(tx, {
        walletId: wallet.id,
        currencyCode: params.currencyCode,
        amount
      });

      return { transaction, deposit, bankInstruction };
    },
    { isolationLevel: "Serializable" }
  );

  if (routeSelection) {
    await persistRoutingDecision(created.transaction.id, routeSelection.ranked);

    try {
      const result = await routeSelection.provider.initiateCollection({
        amount: amount.toString(),
        currencyCode: params.currencyCode,
        payerMsisdnOrAccount: params.payerMsisdnOrAccount ?? "",
        reference
      });

      await prisma.$transaction(async (tx) => {
        await tx.transaction.update({
          where: { id: created.transaction.id },
          data: {
            providerReference: result.providerReference,
            providerKind: routeSelection.ranked.route.providerConfig.kind
          }
        });
        await tx.deposit.update({
          where: { id: created.deposit.id },
          data: {
            providerReference: result.providerReference,
            providerKind: routeSelection.ranked.route.providerConfig.kind
          }
        });
        await tx.providerMovement.update({
          where: { transactionId: created.transaction.id },
          data: {
            providerReference: result.providerReference,
            providerStatus: "PENDING",
            status: "PENDING",
            rawResponse: result.raw ? JSON.parse(JSON.stringify(result.raw)) : undefined
          }
        });
      });
    } catch (error) {
      const reason =
        error instanceof Error
          ? error.message
          : "Collection provider failed to accept the request.";
      await failPendingDeposit(created.transaction.id, reason);
      throw error;
    }
  }

  return {
    transactionId: created.transaction.id,
    reference,
    status: "PENDING" as const,
    bankInstructions: created.bankInstruction
      ? {
          ...created.bankInstruction,
          expiresAt: created.bankInstruction.expiresAt.toISOString()
        }
      : null
  };
}

export async function failPendingDeposit(transactionId: string, reason: string) {
  return prisma.$transaction(
    async (tx) => {
      const transaction = await tx.transaction.findUnique({
        where: { id: transactionId },
        include: { deposit: true }
      });
      if (
        !transaction ||
        transaction.type !== "DEPOSIT" ||
        !transaction.recipientUserId
      ) {
        throw new LedgerError("NOT_FOUND", "Deposit transaction not found.");
      }
      if (transaction.status === "FAILED" || transaction.status === "CANCELLED") {
        return transaction;
      }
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
      await tx.providerMovement.updateMany({
        where: { transactionId },
        data: { status: "FAILED", providerStatus: "FAILED" }
      });
      await tx.bankFundingInstruction.updateMany({
        where: { transactionId, status: { in: ["PENDING", "MATCHED"] } },
        data: { status: "CANCELLED" }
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
    },
    { isolationLevel: "Serializable" }
  );
}

export async function confirmDeposit(
  transactionId: string,
  providerReference?: string
) {
  return prisma.$transaction(
    async (tx) => {
      const transaction = await tx.transaction.findUnique({
        where: { id: transactionId }
      });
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
        data: {
          status: "COMPLETED",
          completedAt: new Date(),
          providerReference: providerReference ?? transaction.providerReference
        }
      });

      await tx.deposit.update({
        where: { transactionId: transaction.id },
        data: { status: "COMPLETED", providerReference }
      });
      await tx.providerMovement.updateMany({
        where: { transactionId: transaction.id },
        data: {
          status: "COMPLETED",
          providerStatus: "SUCCESSFUL",
          providerReference: providerReference ?? transaction.providerReference,
          lastPolledAt: new Date()
        }
      });
      await tx.bankFundingInstruction.updateMany({
        where: { transactionId: transaction.id, status: { in: ["PENDING", "MATCHED"] } },
        data: { status: "SETTLED", matchedAt: new Date() }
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
