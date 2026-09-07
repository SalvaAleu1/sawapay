import assert from "node:assert/strict";
import { prisma } from "../src/lib/db";
import {
  generateMerchantCode,
  generatePersonalAccountNumber
} from "../src/lib/accountNumber";
import { transferFunds } from "../src/lib/ledger";
import { initiateDeposit, confirmDeposit } from "../src/lib/deposits";
import { reserveAvailable, releaseReserved } from "../src/lib/financial/walletEngine";
import { resolvePaymentIdentity } from "../src/lib/identity/paymentIdentity";

const senderEmail = "financial-core-sender@sawapay.test";
const recipientEmail = "financial-core-recipient@sawapay.test";
const revenueEmail = "revenue@sawapay.internal";

async function main() {
  await prisma.currency.upsert({
    where: { code: "USD" },
    update: { isActive: true },
    create: {
      code: "USD",
      name: "US Dollar",
      symbol: "$",
      decimals: 2,
      isActive: true,
      isSettlement: true
    }
  });

  const revenue = await prisma.user.upsert({
    where: { email: revenueEmail },
    update: { status: "ACTIVE" },
    create: {
      email: revenueEmail,
      fullName: "SawaPay Revenue Account",
      passwordHash: "ci-internal-only",
      accountType: "BUSINESS",
      status: "ACTIVE",
      emailVerifiedAt: new Date()
    }
  });
  await prisma.wallet.upsert({
    where: { userId: revenue.id },
    update: {},
    create: { userId: revenue.id }
  });

  const firstAccountNumber = await generatePersonalAccountNumber();
  const secondAccountNumber = await generatePersonalAccountNumber();
  const firstMerchantCode = await generateMerchantCode();

  assert.equal(firstAccountNumber, "SP100000");
  assert.equal(secondAccountNumber, "SP100001");
  assert.equal(firstMerchantCode, "SPM10000");

  const sender = await prisma.user.create({
    data: {
      email: senderEmail,
      fullName: "Financial Core Sender",
      passwordHash: "ci-test-only",
      accountType: "PERSONAL",
      status: "ACTIVE",
      emailVerifiedAt: new Date(),
      countryCode: "SS",
      personalAccount: {
        create: { accountNumber: firstAccountNumber }
      },
      wallets: { create: {} }
    }
  });

  const recipient = await prisma.user.create({
    data: {
      email: recipientEmail,
      fullName: "Financial Core Recipient",
      passwordHash: "ci-test-only",
      accountType: "PERSONAL",
      status: "ACTIVE",
      emailVerifiedAt: new Date(),
      countryCode: "SS",
      personalAccount: {
        create: { accountNumber: secondAccountNumber }
      },
      wallets: { create: {} }
    }
  });

  const senderWallet = await prisma.wallet.findUniqueOrThrow({ where: { userId: sender.id } });

  const resolved = await resolvePaymentIdentity(secondAccountNumber);
  assert.equal(resolved.kind, "PERSONAL");
  assert.equal(resolved.userId, recipient.id);

  const deposit = await initiateDeposit({
    userId: sender.id,
    amount: "200.00",
    currencyCode: "USD",
    channel: "other"
  });

  const pendingBefore = await prisma.walletBalance.findUniqueOrThrow({
    where: {
      walletId_currencyCode: {
        walletId: senderWallet.id,
        currencyCode: "USD"
      }
    }
  });
  assert.equal(pendingBefore.balance.toString(), "0");
  assert.equal(pendingBefore.pendingBalance.toString(), "200");

  await confirmDeposit(deposit.transactionId, "ci-confirmation");

  const senderAfterDeposit = await prisma.walletBalance.findUniqueOrThrow({
    where: {
      walletId_currencyCode: {
        walletId: senderWallet.id,
        currencyCode: "USD"
      }
    }
  });
  assert.equal(senderAfterDeposit.balance.toString(), "200");
  assert.equal(senderAfterDeposit.pendingBalance.toString(), "0");

  const transfer = await transferFunds({
    senderUserId: sender.id,
    recipientAccountNumber: secondAccountNumber,
    currencyCode: "USD",
    amount: "100.00",
    idempotencyKey: "ci-financial-core-transfer"
  });

  const recipientWallet = await prisma.wallet.findUniqueOrThrow({ where: { userId: recipient.id } });
  const revenueWallet = await prisma.wallet.findUniqueOrThrow({ where: { userId: revenue.id } });

  const [senderBalance, recipientBalance, revenueBalance] = await Promise.all([
    prisma.walletBalance.findUniqueOrThrow({
      where: { walletId_currencyCode: { walletId: senderWallet.id, currencyCode: "USD" } }
    }),
    prisma.walletBalance.findUniqueOrThrow({
      where: { walletId_currencyCode: { walletId: recipientWallet.id, currencyCode: "USD" } }
    }),
    prisma.walletBalance.findUniqueOrThrow({
      where: { walletId_currencyCode: { walletId: revenueWallet.id, currencyCode: "USD" } }
    })
  ]);

  assert.equal(senderBalance.balance.toString(), "99.9");
  assert.equal(recipientBalance.balance.toString(), "100");
  assert.equal(revenueBalance.balance.toString(), "0.1");

  const pricingQuote = await prisma.pricingQuote.findUniqueOrThrow({
    where: { transactionId: transfer.transactionId }
  });
  assert.equal(pricingQuote.feeAmount.toString(), "0.1");
  assert.equal(pricingQuote.effectiveFeeBps, 10);
  assert.equal(pricingQuote.chargeMode, "SENDER_ADDED");

  const transferJournals = await prisma.journalEntry.findMany({
    where: { transactionId: transfer.transactionId },
    include: { lines: { include: { ledgerAccount: true } } }
  });
  assert.equal(transferJournals.length, 1);
  assert.equal(transferJournals[0]?.status, "POSTED");

  const debit = transferJournals[0]!.lines
    .filter((line) => line.direction === "DEBIT")
    .reduce((sum, line) => sum + Number(line.amount), 0);
  const credit = transferJournals[0]!.lines
    .filter((line) => line.direction === "CREDIT")
    .reduce((sum, line) => sum + Number(line.amount), 0);
  assert.equal(debit, credit);
  assert.equal(debit, 100.1);

  await prisma.$transaction(async (tx) => {
    await reserveAvailable(tx, {
      walletId: senderWallet.id,
      currencyCode: "USD",
      amount: "10.00"
    });
  });
  let bucket = await prisma.walletBalance.findUniqueOrThrow({
    where: { walletId_currencyCode: { walletId: senderWallet.id, currencyCode: "USD" } }
  });
  assert.equal(bucket.balance.toString(), "89.9");
  assert.equal(bucket.reservedBalance.toString(), "10");

  await prisma.$transaction(async (tx) => {
    await releaseReserved(tx, {
      walletId: senderWallet.id,
      currencyCode: "USD",
      amount: "10.00"
    });
  });
  bucket = await prisma.walletBalance.findUniqueOrThrow({
    where: { walletId_currencyCode: { walletId: senderWallet.id, currencyCode: "USD" } }
  });
  assert.equal(bucket.balance.toString(), "99.9");
  assert.equal(bucket.reservedBalance.toString(), "0");

  const twoAccounts = await prisma.ledgerAccount.findMany({
    where: { currencyCode: "USD" },
    take: 2
  });
  assert.equal(twoAccounts.length, 2);

  let databaseRejectedUnbalancedJournal = false;
  try {
    await prisma.$transaction(async (tx) => {
      const journal = await tx.journalEntry.create({
        data: {
          reference: "SPJ-CI-UNBALANCED",
          status: "PENDING",
          description: "Intentional CI invariant test"
        }
      });
      await tx.journalLine.createMany({
        data: [
          {
            journalEntryId: journal.id,
            ledgerAccountId: twoAccounts[0]!.id,
            direction: "DEBIT",
            amount: "10"
          },
          {
            journalEntryId: journal.id,
            ledgerAccountId: twoAccounts[1]!.id,
            direction: "CREDIT",
            amount: "9"
          }
        ]
      });
      await tx.journalEntry.update({
        where: { id: journal.id },
        data: { status: "POSTED", postedAt: new Date() }
      });
    });
  } catch {
    databaseRejectedUnbalancedJournal = true;
  }
  assert.equal(databaseRejectedUnbalancedJournal, true);

  console.log("Financial core verification passed.");
}

main()
  .finally(async () => {
    await prisma.$disconnect();
  })
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
