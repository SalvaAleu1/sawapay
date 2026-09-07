import "server-only";
import crypto from "node:crypto";
import { Decimal } from "@prisma/client/runtime/library";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { encryptSecret, decryptSecret } from "@/lib/security/secretBox";
import { LedgerError } from "@/lib/financial/errors";
import { confirmDeposit } from "@/lib/deposits";
import { completeWithdrawal } from "@/lib/withdrawals";

export function maskBankAccount(accountNumber: string) {
  const normalized = accountNumber.replace(/\s+/g, "");
  if (normalized.length <= 4) return "****" + normalized;
  return "****" + normalized.slice(-4);
}

function bankReference(prefix = "SPB") {
  return `${prefix}-${crypto.randomBytes(6).toString("hex").toUpperCase()}`;
}

export async function createBankFundingInstruction(
  tx: Prisma.TransactionClient,
  args: {
    transactionId: string;
    amount: Decimal;
    currencyCode: string;
    countryCode: string;
  }
) {
  const settlementAccount = await tx.bankSettlementAccount.findFirst({
    where: {
      currencyCode: args.currencyCode,
      countryCode: args.countryCode,
      isActive: true
    },
    orderBy: { createdAt: "asc" }
  });
  if (!settlementAccount) {
    throw new LedgerError(
      "BANK_FUNDING_UNAVAILABLE",
      "SawaPay does not yet have an active bank funding account for this currency and country."
    );
  }

  const instruction = await tx.bankFundingInstruction.create({
    data: {
      transactionId: args.transactionId,
      settlementAccountId: settlementAccount.id,
      reference: bankReference("SPB"),
      expectedAmount: args.amount,
      currencyCode: args.currencyCode,
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000)
    }
  });

  return {
    reference: instruction.reference,
    bankName: settlementAccount.bankName,
    accountName: settlementAccount.accountName,
    accountNumber: decryptSecret(settlementAccount.accountNumberEncrypted),
    accountNumberMasked: settlementAccount.accountNumberMasked,
    currencyCode: args.currencyCode,
    amount: args.amount.toString(),
    expiresAt: instruction.expiresAt
  };
}

export async function createBankPayoutInstruction(
  tx: Prisma.TransactionClient,
  args: {
    transactionId: string;
    beneficiaryName: string;
    accountNumber: string;
    bankName: string;
    bankCode?: string;
  }
) {
  return tx.bankPayoutInstruction.create({
    data: {
      transactionId: args.transactionId,
      beneficiaryName: args.beneficiaryName,
      accountNumberEncrypted: encryptSecret(args.accountNumber),
      accountNumberMasked: maskBankAccount(args.accountNumber),
      bankName: args.bankName,
      bankCode: args.bankCode
    }
  });
}

export async function registerBankSettlementAccount(args: {
  bankName: string;
  accountName: string;
  accountNumber: string;
  currencyCode: string;
  countryCode: string;
  bankCode?: string;
  branchCode?: string;
  swiftCode?: string;
}) {
  return prisma.bankSettlementAccount.create({
    data: {
      bankName: args.bankName,
      accountName: args.accountName,
      accountNumberEncrypted: encryptSecret(args.accountNumber),
      accountNumberMasked: maskBankAccount(args.accountNumber),
      currencyCode: args.currencyCode,
      countryCode: args.countryCode,
      bankCode: args.bankCode,
      branchCode: args.branchCode,
      swiftCode: args.swiftCode
    }
  });
}

export async function reconcileBankDeposit(args: {
  fundingReference: string;
  externalReference: string;
  amount: Decimal | string | number;
  currencyCode: string;
  rawPayload?: Prisma.InputJsonValue;
}) {
  const amount = new Decimal(args.amount);

  const prepared = await prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT "id" FROM "BankFundingInstruction"
      WHERE "reference" = ${args.fundingReference}
      FOR UPDATE
    `;
    if (!rows[0]) {
      throw new LedgerError("BANK_REFERENCE_NOT_FOUND", "Bank funding reference was not found.");
    }

    const instruction = await tx.bankFundingInstruction.findUniqueOrThrow({
      where: { id: rows[0].id }
    });

    const exact =
      instruction.status === "PENDING" &&
      instruction.currencyCode === args.currencyCode &&
      instruction.expectedAmount.eq(amount) &&
      instruction.expiresAt > new Date();

    const reconciliation = await tx.reconciliationRecord.upsert({
      where: {
        source_externalReference: {
          source: "BANK",
          externalReference: args.externalReference
        }
      },
      update: {},
      create: {
        source: "BANK",
        externalReference: args.externalReference,
        transactionId: exact ? instruction.transactionId : null,
        amount,
        currencyCode: args.currencyCode,
        status: exact ? "MATCHED" : "EXCEPTION",
        matchedAt: exact ? new Date() : null,
        rawPayload: args.rawPayload
      }
    });

    if (!exact) {
      return { matched: false as const, instruction, reconciliation };
    }

    await tx.bankFundingInstruction.update({
      where: { id: instruction.id },
      data: { status: "MATCHED", matchedAt: new Date() }
    });
    return { matched: true as const, instruction, reconciliation };
  }, { isolationLevel: "Serializable" });

  if (!prepared.matched) {
    throw new LedgerError(
      "BANK_RECONCILIATION_MISMATCH",
      "Bank amount, currency, reference, expiry or instruction status did not match."
    );
  }

  try {
    const transaction = await confirmDeposit(
      prepared.instruction.transactionId,
      args.externalReference
    );
    await prisma.$transaction([
      prisma.bankFundingInstruction.update({
        where: { id: prepared.instruction.id },
        data: { status: "SETTLED" }
      }),
      prisma.reconciliationRecord.update({
        where: { id: prepared.reconciliation.id },
        data: {
          transactionId: prepared.instruction.transactionId,
          status: "MATCHED",
          matchedAt: new Date()
        }
      })
    ]);
    return transaction;
  } catch (error) {
    await prisma.$transaction([
      prisma.bankFundingInstruction.update({
        where: { id: prepared.instruction.id },
        data: { status: "PENDING", matchedAt: null }
      }),
      prisma.reconciliationRecord.update({
        where: { id: prepared.reconciliation.id },
        data: { status: "EXCEPTION", transactionId: null, matchedAt: null }
      })
    ]);
    throw error;
  }
}

export async function createSettlementBatch(args: {
  adminId: string;
  currencyCode: string;
  bankSettlementAccountId: string;
}) {
  return prisma.$transaction(async (tx) => {
    const account = await tx.bankSettlementAccount.findFirst({
      where: {
        id: args.bankSettlementAccountId,
        currencyCode: args.currencyCode,
        isActive: true
      }
    });
    if (!account) {
      throw new LedgerError("SETTLEMENT_ACCOUNT_INVALID", "Settlement bank account is not active for this currency.");
    }

    const payouts = await tx.bankPayoutInstruction.findMany({
      where: {
        transaction: {
          currencyCode: args.currencyCode,
          status: "PENDING",
          settlementItem: null
        }
      },
      include: { transaction: true },
      orderBy: { createdAt: "asc" },
      take: 100
    });
    if (payouts.length === 0) {
      throw new LedgerError("NO_BANK_PAYOUTS", "No pending bank withdrawals are ready for settlement.");
    }

    const totalAmount = payouts.reduce(
      (sum, item) => sum.add(item.transaction.amount),
      new Decimal(0)
    );

    return tx.settlementBatch.create({
      data: {
        reference: bankReference("SPSET"),
        currencyCode: args.currencyCode,
        bankSettlementAccountId: account.id,
        status: "READY",
        totalAmount,
        itemCount: payouts.length,
        createdByAdminId: args.adminId,
        items: {
          create: payouts.map((item) => ({
            transactionId: item.transactionId,
            amount: item.transaction.amount,
            beneficiaryName: item.beneficiaryName,
            accountNumberEncrypted: item.accountNumberEncrypted,
            accountNumberMasked: item.accountNumberMasked,
            bankName: item.bankName,
            bankCode: item.bankCode
          }))
        }
      },
      include: { items: true }
    });
  }, { isolationLevel: "Serializable" });
}

export async function submitSettlementBatch(batchId: string) {
  return prisma.$transaction(async (tx) => {
    const batch = await tx.settlementBatch.findUnique({
      where: { id: batchId },
      include: { items: true }
    });
    if (!batch || batch.status !== "READY") {
      throw new LedgerError("INVALID_SETTLEMENT_STATE", "Settlement batch is not ready for submission.");
    }

    await tx.settlementItem.updateMany({
      where: { batchId, status: "PENDING" },
      data: { status: "SUBMITTED" }
    });
    return tx.settlementBatch.update({
      where: { id: batchId },
      data: { status: "SUBMITTED", submittedAt: new Date() }
    });
  });
}

export async function getSettlementBatchInstructions(batchId: string) {
  const batch = await prisma.settlementBatch.findUniqueOrThrow({
    where: { id: batchId },
    include: { bankSettlementAccount: true, items: true }
  });
  return {
    reference: batch.reference,
    currencyCode: batch.currencyCode,
    debitAccount: {
      bankName: batch.bankSettlementAccount.bankName,
      accountName: batch.bankSettlementAccount.accountName,
      accountNumber: decryptSecret(batch.bankSettlementAccount.accountNumberEncrypted)
    },
    items: batch.items.map((item) => ({
      id: item.id,
      transactionId: item.transactionId,
      amount: item.amount.toString(),
      beneficiaryName: item.beneficiaryName,
      bankName: item.bankName,
      bankCode: item.bankCode,
      accountNumber: decryptSecret(item.accountNumberEncrypted)
    }))
  };
}

export async function settleSettlementItem(args: {
  itemId: string;
  externalReference: string;
}) {
  const item = await prisma.settlementItem.findUnique({
    where: { id: args.itemId },
    include: { transaction: true, batch: true }
  });
  if (!item) throw new LedgerError("SETTLEMENT_ITEM_NOT_FOUND", "Settlement item not found.");
  if (item.status === "SETTLED") return item;
  if (item.status !== "SUBMITTED") {
    throw new LedgerError("INVALID_SETTLEMENT_STATE", "Settlement item has not been submitted.");
  }

  await completeWithdrawal(item.transactionId, args.externalReference);

  return prisma.$transaction(async (tx) => {
    const settled = await tx.settlementItem.update({
      where: { id: item.id },
      data: {
        status: "SETTLED",
        externalReference: args.externalReference
      }
    });

    await tx.reconciliationRecord.upsert({
      where: {
        source_externalReference: {
          source: "BANK",
          externalReference: args.externalReference
        }
      },
      update: {
        transactionId: item.transactionId,
        status: "MATCHED",
        matchedAt: new Date()
      },
      create: {
        source: "BANK",
        externalReference: args.externalReference,
        transactionId: item.transactionId,
        amount: item.amount,
        currencyCode: item.transaction.currencyCode,
        status: "MATCHED",
        matchedAt: new Date()
      }
    });

    const remaining = await tx.settlementItem.count({
      where: { batchId: item.batchId, status: { not: "SETTLED" } }
    });
    if (remaining === 0) {
      await tx.settlementBatch.update({
        where: { id: item.batchId },
        data: { status: "SETTLED", settledAt: new Date() }
      });
    }
    return settled;
  });
}
