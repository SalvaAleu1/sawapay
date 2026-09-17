import "server-only";
import { Decimal } from "@prisma/client/runtime/library";
import type { PricingChargeMode, Prisma } from "@prisma/client";
import { positiveMoney } from "@/lib/core/money";
import { LedgerError } from "@/lib/financial/errors";
import {
  ensureWallet,
  getOrCreateBalanceRow,
  type FinancialTx
} from "@/lib/financial/walletEngine";
import { ensureLedgerAccount } from "@/lib/financial/generalLedger";

const SYSTEM_REVENUE_USER_EMAIL = "revenue@sawapay.internal";

export function cardSettlementAmounts(
  amount: Decimal,
  feeAmount: Decimal,
  chargeMode: PricingChargeMode
) {
  if (chargeMode === "RECIPIENT_DEDUCTED") {
    const merchantNet = amount.sub(feeAmount);
    if (merchantNet.lte(0)) {
      throw new LedgerError("INVALID_FEE", "Card fee cannot consume the payment amount.");
    }
    return {
      customerCharge: amount,
      merchantNet,
      feeRevenue: feeAmount
    };
  }

  if (chargeMode === "PLATFORM_ABSORBED") {
    return {
      customerCharge: amount,
      merchantNet: amount,
      feeRevenue: new Decimal(0)
    };
  }

  return {
    customerCharge: amount.add(feeAmount),
    merchantNet: amount,
    feeRevenue: feeAmount
  };
}

export async function getCardClearingAccount(
  tx: FinancialTx,
  providerKey: string,
  currencyCode: string
) {
  return ensureLedgerAccount(tx, {
    accountCode: `PROVIDER:${providerKey}:CARD_CLEARING:${currencyCode}`,
    ownerType: "PROVIDER",
    ownerId: providerKey,
    category: "ASSET",
    purpose: "CARD_ACQUIRER_CLEARING",
    currencyCode
  });
}

export async function getChargebackReceivableAccount(
  tx: FinancialTx,
  businessAccountId: string,
  currencyCode: string
) {
  return ensureLedgerAccount(tx, {
    accountCode: `BUSINESS:${businessAccountId}:CHARGEBACK_RECEIVABLE:${currencyCode}`,
    ownerType: "BUSINESS",
    ownerId: businessAccountId,
    category: "ASSET",
    purpose: "MERCHANT_CHARGEBACK_RECEIVABLE",
    currencyCode
  });
}

export async function getRevenueWalletId(tx: FinancialTx) {
  const systemUser = await tx.user.findUnique({
    where: { email: SYSTEM_REVENUE_USER_EMAIL },
    select: { id: true }
  });
  if (!systemUser) {
    throw new LedgerError(
      "REVENUE_ACCOUNT_MISSING",
      "SawaPay revenue account is not seeded."
    );
  }
  return (await ensureWallet(tx, systemUser.id)).id;
}

async function lockWalletBalance(
  tx: FinancialTx,
  walletId: string,
  currencyCode: string
) {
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

/** Reserve as much as possible without allowing a wallet to become negative. */
export async function reserveUpToAvailable(
  tx: FinancialTx,
  args: { walletId: string; currencyCode: string; amount: Decimal | string | number }
) {
  const requested = positiveMoney(args.amount, args.currencyCode);
  const row = await lockWalletBalance(tx, args.walletId, args.currencyCode);
  const reserved = Decimal.min(row.balance, requested);
  if (reserved.lte(0)) return new Decimal(0);

  await tx.walletBalance.update({
    where: { id: row.id },
    data: {
      balance: row.balance.sub(reserved),
      reservedBalance: row.reservedBalance.add(reserved)
    }
  });
  return reserved;
}

/**
 * Consume funds that were reserved before an external refund/chargeback was
 * finalized. The available balance is unchanged because it was reduced at the
 * time of reservation; only the reserved bucket leaves the wallet here.
 */
export async function consumeReservedWallet(
  tx: FinancialTx,
  args: {
    walletId: string;
    currencyCode: string;
    amount: Decimal | string | number;
    transactionId: string;
  }
) {
  const amount = positiveMoney(args.amount, args.currencyCode);
  const row = await lockWalletBalance(tx, args.walletId, args.currencyCode);
  if (row.reservedBalance.lt(amount)) {
    throw new LedgerError(
      "INSUFFICIENT_RESERVED_BALANCE",
      "Reserved merchant funds are inconsistent with the card operation."
    );
  }

  await tx.walletBalance.update({
    where: { id: row.id },
    data: { reservedBalance: row.reservedBalance.sub(amount) }
  });
  await tx.ledgerEntry.create({
    data: {
      transactionId: args.transactionId,
      walletId: args.walletId,
      currencyCode: args.currencyCode,
      direction: "DEBIT",
      amount,
      balanceAfter: row.balance
    }
  });
  return row.balance;
}

export type CardFinancialTx = Prisma.TransactionClient;
