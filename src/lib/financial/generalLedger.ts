import "server-only";
import { Decimal } from "@prisma/client/runtime/library";
import type {
  LedgerAccountCategory,
  LedgerAccountOwnerType,
  LedgerDirection,
  Prisma
} from "@prisma/client";
import { generateJournalReference } from "@/lib/accountNumber";
import { positiveMoney } from "@/lib/core/money";
import { LedgerError } from "@/lib/financial/errors";
import type { FinancialTx } from "@/lib/financial/walletEngine";

export interface LedgerAccountSpec {
  accountCode: string;
  ownerType: LedgerAccountOwnerType;
  ownerId?: string;
  category: LedgerAccountCategory;
  purpose: string;
  currencyCode: string;
}

export async function ensureLedgerAccount(tx: FinancialTx, spec: LedgerAccountSpec) {
  return tx.ledgerAccount.upsert({
    where: { accountCode: spec.accountCode },
    update: {},
    create: {
      accountCode: spec.accountCode,
      ownerType: spec.ownerType,
      ownerId: spec.ownerId,
      category: spec.category,
      purpose: spec.purpose,
      currencyCode: spec.currencyCode
    }
  });
}

export async function getUserWalletLiabilityAccount(
  tx: FinancialTx,
  userId: string,
  currencyCode: string
) {
  return ensureLedgerAccount(tx, {
    accountCode: "USER:" + userId + ":WALLET:" + currencyCode,
    ownerType: "USER",
    ownerId: userId,
    category: "LIABILITY",
    purpose: "CUSTOMER_WALLET",
    currencyCode
  });
}

export async function getRevenueAccount(tx: FinancialTx, currencyCode: string) {
  return ensureLedgerAccount(tx, {
    accountCode: "SYS:REVENUE:" + currencyCode,
    ownerType: "SYSTEM",
    category: "REVENUE",
    purpose: "TRANSACTION_FEE_REVENUE",
    currencyCode
  });
}

export async function getDepositClearingAccount(tx: FinancialTx, currencyCode: string) {
  return ensureLedgerAccount(tx, {
    accountCode: "SYS:DEPOSIT_CLEARING:" + currencyCode,
    ownerType: "SYSTEM",
    category: "ASSET",
    purpose: "DEPOSIT_SETTLEMENT_CLEARING",
    currencyCode
  });
}

export async function getPayoutClearingAccount(tx: FinancialTx, currencyCode: string) {
  return ensureLedgerAccount(tx, {
    accountCode: "SYS:PAYOUT_CLEARING:" + currencyCode,
    ownerType: "SYSTEM",
    category: "CLEARING",
    purpose: "PAYOUT_SETTLEMENT_CLEARING",
    currencyCode
  });
}

export async function getFxClearingAccount(tx: FinancialTx, currencyCode: string) {
  return ensureLedgerAccount(tx, {
    accountCode: "SYS:FX_CLEARING:" + currencyCode,
    ownerType: "SYSTEM",
    category: "CLEARING",
    purpose: "FOREIGN_EXCHANGE_CLEARING",
    currencyCode
  });
}

export interface JournalLineInput {
  ledgerAccountId: string;
  direction: LedgerDirection;
  amount: Decimal | string | number;
}

export async function postJournal(
  tx: FinancialTx,
  args: {
    transactionId?: string;
    description?: string;
    metadata?: Prisma.InputJsonValue;
    lines: JournalLineInput[];
  }
) {
  if (args.lines.length < 2) {
    throw new LedgerError("INVALID_JOURNAL", "A journal requires at least two lines.");
  }

  const accounts = await tx.ledgerAccount.findMany({
    where: { id: { in: [...new Set(args.lines.map((line) => line.ledgerAccountId))] } }
  });
  const byId = new Map(accounts.map((account) => [account.id, account]));
  const totals = new Map<string, { debit: Decimal; credit: Decimal }>();

  const normalized = args.lines.map((line) => {
    const account = byId.get(line.ledgerAccountId);
    if (!account || !account.isActive) {
      throw new LedgerError("INVALID_LEDGER_ACCOUNT", "Journal references an inactive or missing ledger account.");
    }
    const amount = positiveMoney(line.amount, account.currencyCode);
    const total = totals.get(account.currencyCode) ?? {
      debit: new Decimal(0),
      credit: new Decimal(0)
    };
    if (line.direction === "DEBIT") total.debit = total.debit.add(amount);
    else total.credit = total.credit.add(amount);
    totals.set(account.currencyCode, total);
    return { ...line, amount };
  });

  for (const [currencyCode, total] of totals) {
    if (!total.debit.eq(total.credit)) {
      throw new LedgerError(
        "UNBALANCED_JOURNAL",
        "Journal is not balanced for " + currencyCode + "."
      );
    }
  }

  const journal = await tx.journalEntry.create({
    data: {
      reference: generateJournalReference(),
      transactionId: args.transactionId,
      status: "PENDING",
      description: args.description,
      metadata: args.metadata
    }
  });

  await tx.journalLine.createMany({
    data: normalized.map((line) => ({
      journalEntryId: journal.id,
      ledgerAccountId: line.ledgerAccountId,
      direction: line.direction,
      amount: line.amount
    }))
  });

  return tx.journalEntry.update({
    where: { id: journal.id },
    data: { status: "POSTED", postedAt: new Date() },
    include: { lines: true }
  });
}

export async function reversePostedJournalsForTransaction(
  tx: FinancialTx,
  transactionId: string,
  reason: string
) {
  const journals = await tx.journalEntry.findMany({
    where: { transactionId, status: "POSTED" },
    include: { lines: true }
  });

  for (const journal of journals) {
    await postJournal(tx, {
      transactionId,
      description: "Reversal: " + (journal.description ?? journal.reference),
      metadata: { reversesJournalId: journal.id, reason },
      lines: journal.lines.map((line) => ({
        ledgerAccountId: line.ledgerAccountId,
        direction: line.direction === "DEBIT" ? "CREDIT" : "DEBIT",
        amount: line.amount
      }))
    });
  }
}
