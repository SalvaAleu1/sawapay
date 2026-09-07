import "server-only";
import { Decimal } from "@prisma/client/runtime/library";
import type { Prisma } from "@prisma/client";
import { positiveMoney } from "@/lib/core/money";
import { LedgerError } from "@/lib/financial/errors";

export type FinancialTx = Prisma.TransactionClient;

export async function assertActiveCurrency(tx: FinancialTx, currencyCode: string) {
  const currency = await tx.currency.findUnique({ where: { code: currencyCode } });
  if (!currency || !currency.isActive) {
    throw new LedgerError("UNSUPPORTED_CURRENCY", "This currency is not active on SawaPay.");
  }
  return currency;
}

export async function ensureWallet(tx: FinancialTx, userId: string) {
  return tx.wallet.upsert({
    where: { userId },
    update: {},
    create: { userId }
  });
}

export async function getOrCreateBalanceRow(
  tx: FinancialTx,
  walletId: string,
  currencyCode: string
) {
  await assertActiveCurrency(tx, currencyCode);
  return tx.walletBalance.upsert({
    where: { walletId_currencyCode: { walletId, currencyCode } },
    update: {},
    create: {
      walletId,
      currencyCode,
      balance: new Decimal(0),
      pendingBalance: new Decimal(0),
      reservedBalance: new Decimal(0)
    }
  });
}

async function lockBalance(
  tx: FinancialTx,
  walletId: string,
  currencyCode: string
): Promise<{
  id: string;
  balance: Decimal;
  pendingBalance: Decimal;
  reservedBalance: Decimal;
}> {
  await getOrCreateBalanceRow(tx, walletId, currencyCode);

  const rows = await tx.$queryRaw<
    Array<{
      id: string;
      balance: string;
      pendingBalance: string;
      reservedBalance: string;
    }>
  >`
    SELECT "id", "balance", "pendingBalance", "reservedBalance"
    FROM "WalletBalance"
    WHERE "walletId" = ${walletId} AND "currencyCode" = ${currencyCode}
    FOR UPDATE
  `;

  const row = rows[0];
  if (!row) throw new LedgerError("WALLET_NOT_FOUND", "Wallet currency balance was not found.");

  return {
    id: row.id,
    balance: new Decimal(row.balance),
    pendingBalance: new Decimal(row.pendingBalance),
    reservedBalance: new Decimal(row.reservedBalance)
  };
}

export async function debitAvailable(
  tx: FinancialTx,
  args: {
    walletId: string;
    currencyCode: string;
    amount: Decimal | string | number;
    transactionId: string;
  }
): Promise<Decimal> {
  const amount = positiveMoney(args.amount, args.currencyCode);
  const row = await lockBalance(tx, args.walletId, args.currencyCode);
  if (row.balance.lt(amount)) {
    throw new LedgerError("INSUFFICIENT_BALANCE", "Insufficient available balance.");
  }

  const next = row.balance.sub(amount);
  await tx.walletBalance.update({ where: { id: row.id }, data: { balance: next } });
  await tx.ledgerEntry.create({
    data: {
      transactionId: args.transactionId,
      walletId: args.walletId,
      currencyCode: args.currencyCode,
      direction: "DEBIT",
      amount,
      balanceAfter: next
    }
  });
  return next;
}

export async function creditAvailable(
  tx: FinancialTx,
  args: {
    walletId: string;
    currencyCode: string;
    amount: Decimal | string | number;
    transactionId: string;
  }
): Promise<Decimal> {
  const amount = positiveMoney(args.amount, args.currencyCode);
  const row = await lockBalance(tx, args.walletId, args.currencyCode);
  const next = row.balance.add(amount);

  await tx.walletBalance.update({ where: { id: row.id }, data: { balance: next } });
  await tx.ledgerEntry.create({
    data: {
      transactionId: args.transactionId,
      walletId: args.walletId,
      currencyCode: args.currencyCode,
      direction: "CREDIT",
      amount,
      balanceAfter: next
    }
  });
  return next;
}

export async function reserveAvailable(
  tx: FinancialTx,
  args: { walletId: string; currencyCode: string; amount: Decimal | string | number }
) {
  const amount = positiveMoney(args.amount, args.currencyCode);
  const row = await lockBalance(tx, args.walletId, args.currencyCode);
  if (row.balance.lt(amount)) {
    throw new LedgerError("INSUFFICIENT_BALANCE", "Insufficient available balance.");
  }

  return tx.walletBalance.update({
    where: { id: row.id },
    data: {
      balance: row.balance.sub(amount),
      reservedBalance: row.reservedBalance.add(amount)
    }
  });
}

export async function releaseReserved(
  tx: FinancialTx,
  args: { walletId: string; currencyCode: string; amount: Decimal | string | number }
) {
  const amount = positiveMoney(args.amount, args.currencyCode);
  const row = await lockBalance(tx, args.walletId, args.currencyCode);
  if (row.reservedBalance.lt(amount)) {
    throw new LedgerError("INSUFFICIENT_RESERVED_BALANCE", "Insufficient reserved balance.");
  }

  return tx.walletBalance.update({
    where: { id: row.id },
    data: {
      balance: row.balance.add(amount),
      reservedBalance: row.reservedBalance.sub(amount)
    }
  });
}

export async function increasePending(
  tx: FinancialTx,
  args: { walletId: string; currencyCode: string; amount: Decimal | string | number }
) {
  const amount = positiveMoney(args.amount, args.currencyCode);
  const row = await lockBalance(tx, args.walletId, args.currencyCode);
  return tx.walletBalance.update({
    where: { id: row.id },
    data: { pendingBalance: row.pendingBalance.add(amount) }
  });
}

export async function decreasePending(
  tx: FinancialTx,
  args: { walletId: string; currencyCode: string; amount: Decimal | string | number }
) {
  const amount = positiveMoney(args.amount, args.currencyCode);
  const row = await lockBalance(tx, args.walletId, args.currencyCode);
  if (row.pendingBalance.lt(amount)) {
    throw new LedgerError("INSUFFICIENT_PENDING_BALANCE", "Insufficient pending balance.");
  }
  return tx.walletBalance.update({
    where: { id: row.id },
    data: { pendingBalance: row.pendingBalance.sub(amount) }
  });
}

export async function settlePendingCredit(
  tx: FinancialTx,
  args: {
    walletId: string;
    currencyCode: string;
    amount: Decimal | string | number;
    transactionId: string;
  }
) {
  const amount = positiveMoney(args.amount, args.currencyCode);
  const row = await lockBalance(tx, args.walletId, args.currencyCode);
  if (row.pendingBalance.lt(amount)) {
    throw new LedgerError("INSUFFICIENT_PENDING_BALANCE", "Pending deposit balance is inconsistent.");
  }

  const next = row.balance.add(amount);
  await tx.walletBalance.update({
    where: { id: row.id },
    data: {
      balance: next,
      pendingBalance: row.pendingBalance.sub(amount)
    }
  });
  await tx.ledgerEntry.create({
    data: {
      transactionId: args.transactionId,
      walletId: args.walletId,
      currencyCode: args.currencyCode,
      direction: "CREDIT",
      amount,
      balanceAfter: next
    }
  });
  return next;
}
