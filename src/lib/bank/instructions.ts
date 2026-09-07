import "server-only";
import crypto from "node:crypto";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { Decimal } from "@prisma/client/runtime/library";
import { encryptSecret, decryptSecret } from "@/lib/security/secretBox";
import { LedgerError } from "@/lib/financial/errors";

export function maskBankAccount(accountNumber: string) {
  const normalized = accountNumber.replace(/\s+/g, "");
  if (normalized.length <= 4) return "****" + normalized;
  return "****" + normalized.slice(-4);
}

export function createBankReference(prefix = "SPB") {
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
      reference: createBankReference("SPB"),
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

export function encryptedSettlementAccountData(args: {
  bankName: string;
  accountName: string;
  accountNumber: string;
  currencyCode: string;
  countryCode: string;
  bankCode?: string;
  branchCode?: string;
  swiftCode?: string;
}) {
  return {
    bankName: args.bankName,
    accountName: args.accountName,
    accountNumberEncrypted: encryptSecret(args.accountNumber),
    accountNumberMasked: maskBankAccount(args.accountNumber),
    currencyCode: args.currencyCode,
    countryCode: args.countryCode,
    bankCode: args.bankCode,
    branchCode: args.branchCode,
    swiftCode: args.swiftCode
  };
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
    data: encryptedSettlementAccountData(args)
  });
}
