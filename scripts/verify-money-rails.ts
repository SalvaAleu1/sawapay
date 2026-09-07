import assert from "node:assert/strict";
import { prisma } from "../src/lib/db";
import {
  generatePersonalAccountNumber
} from "../src/lib/accountNumber";
import { previewInternalTransfer } from "../src/lib/transfers";
import { transferFunds } from "../src/lib/ledger";
import { initiateDeposit } from "../src/lib/deposits";
import { confirmDeposit } from "../src/lib/deposits";
import { initiateWithdrawal } from "../src/lib/withdrawals";
import {
  registerBankSettlementAccount
} from "../src/lib/bank/instructions";
import {
  reconcileBankDeposit,
  createSettlementBatch,
  submitSettlementBatch,
  getSettlementBatchInstructions,
  settleSettlementItem
} from "../src/lib/bank/settlement";
import { mtnMomoProvider } from "../src/lib/providers/mtnMomo";

async function setupUser(email: string, name: string) {
  const accountNumber = await generatePersonalAccountNumber();
  return prisma.user.create({
    data: {
      email,
      fullName: name,
      passwordHash: "ci-test-only",
      accountType: "PERSONAL",
      status: "ACTIVE",
      emailVerifiedAt: new Date(),
      countryCode: "SS",
      personalAccount: { create: { accountNumber } },
      wallets: { create: {} }
    },
    include: { personalAccount: true, wallets: true }
  });
}

async function verifyInternalAndBankRails() {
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
    where: { email: "revenue@sawapay.internal" },
    update: { status: "ACTIVE" },
    create: {
      email: "revenue@sawapay.internal",
      fullName: "SawaPay Revenue",
      passwordHash: "ci-internal-only",
      accountType: "BUSINESS",
      status: "ACTIVE",
      emailVerifiedAt: new Date(),
      countryCode: "SS"
    }
  });
  await prisma.wallet.upsert({
    where: { userId: revenue.id },
    update: {},
    create: { userId: revenue.id }
  });

  const sender = await setupUser("phase13-sender@sawapay.test", "Phase 13 Sender");
  const recipient = await setupUser("phase13-recipient@sawapay.test", "Phase 13 Recipient");

  const opening = await initiateDeposit({
    userId: sender.id,
    amount: "500",
    currencyCode: "USD",
    channel: "other"
  });
  await confirmDeposit(opening.transactionId, "phase13-opening");

  const preview = await previewInternalTransfer({
    senderUserId: sender.id,
    recipientAccountNumber: recipient.personalAccount!.accountNumber,
    currencyCode: "USD",
    amount: "25"
  });
  assert.equal(preview.recipient.displayName, "Phase 13 Recipient");
  assert.equal(preview.classification, "DOMESTIC");
  assert.equal(preview.currencyCode, "USD");
  assert.ok(Number(preview.estimatedTotalDebit) >= 25);

  const transfer = await transferFunds({
    senderUserId: sender.id,
    recipientAccountNumber: recipient.personalAccount!.accountNumber,
    currencyCode: "USD",
    amount: "25",
    idempotencyKey: "phase13-transfer"
  });

  const transferRecord = await prisma.internalTransfer.findUniqueOrThrow({
    where: { transactionId: transfer.transactionId }
  });
  assert.equal(transferRecord.senderIdentifierSnapshot, sender.personalAccount!.accountNumber);
  assert.equal(transferRecord.recipientIdentifierSnapshot, recipient.personalAccount!.accountNumber);
  assert.equal(transferRecord.classification, "DOMESTIC");

  const settlementAccount = await registerBankSettlementAccount({
    bankName: "CI Settlement Bank",
    accountName: "SawaPay CI",
    accountNumber: "001122334455",
    currencyCode: "USD",
    countryCode: "SS",
    swiftCode: "CIBKSSJB"
  });
  assert.equal(settlementAccount.accountNumberMasked, "****4455");
  assert.notEqual(settlementAccount.accountNumberEncrypted, "001122334455");

  const wallet = await prisma.wallet.findUniqueOrThrow({ where: { userId: sender.id } });
  const beforeBank = await prisma.walletBalance.findUniqueOrThrow({
    where: { walletId_currencyCode: { walletId: wallet.id, currencyCode: "USD" } }
  });

  const bankDeposit = await initiateDeposit({
    userId: sender.id,
    amount: "50",
    currencyCode: "USD",
    channel: "bank"
  });
  assert.ok(bankDeposit.bankInstructions);
  assert.equal(bankDeposit.bankInstructions!.accountNumber, "001122334455");

  const pendingBank = await prisma.walletBalance.findUniqueOrThrow({
    where: { walletId_currencyCode: { walletId: wallet.id, currencyCode: "USD" } }
  });
  assert.equal(
    pendingBank.pendingBalance.sub(beforeBank.pendingBalance).toString(),
    "50"
  );
  assert.equal(pendingBank.balance.toString(), beforeBank.balance.toString());

  await reconcileBankDeposit({
    fundingReference: bankDeposit.bankInstructions!.reference,
    externalReference: "BANK-CREDIT-001",
    amount: "50",
    currencyCode: "USD"
  });

  const fundingInstruction = await prisma.bankFundingInstruction.findUniqueOrThrow({
    where: { transactionId: bankDeposit.transactionId }
  });
  assert.equal(fundingInstruction.status, "SETTLED");

  const afterBank = await prisma.walletBalance.findUniqueOrThrow({
    where: { walletId_currencyCode: { walletId: wallet.id, currencyCode: "USD" } }
  });
  assert.equal(afterBank.pendingBalance.toString(), beforeBank.pendingBalance.toString());
  assert.equal(afterBank.balance.sub(pendingBank.balance).toString(), "50");

  const withdrawal = await initiateWithdrawal({
    userId: sender.id,
    amount: "20",
    currencyCode: "USD",
    channel: "bank",
    destinationDetail: "998877665544",
    beneficiaryName: "Bank Beneficiary",
    bankName: "Receiver Bank",
    bankCode: "RCV01",
    idempotencyKey: "phase15-bank-payout"
  });

  const payout = await prisma.bankPayoutInstruction.findUniqueOrThrow({
    where: { transactionId: withdrawal.transactionId }
  });
  assert.equal(payout.accountNumberMasked, "****5544");
  assert.notEqual(payout.accountNumberEncrypted, "998877665544");

  const withdrawalRecord = await prisma.withdrawal.findUniqueOrThrow({
    where: { transactionId: withdrawal.transactionId }
  });
  assert.equal(withdrawalRecord.destinationDetail, "****5544");

  const admin = await prisma.adminUser.create({
    data: {
      email: "phase15-admin@sawapay.test",
      fullName: "Settlement Admin",
      passwordHash: "ci-test-only",
      role: "SUPER_ADMIN"
    }
  });

  const batch = await createSettlementBatch({
    adminId: admin.id,
    currencyCode: "USD",
    bankSettlementAccountId: settlementAccount.id
  });
  assert.equal(batch.itemCount, 1);
  assert.equal(batch.status, "READY");

  const exportData = await getSettlementBatchInstructions(batch.id);
  assert.equal(exportData.items[0]?.accountNumber, "998877665544");

  await submitSettlementBatch(batch.id);
  const submittedItem = await prisma.settlementItem.findFirstOrThrow({
    where: { batchId: batch.id }
  });
  assert.equal(submittedItem.status, "SUBMITTED");

  await settleSettlementItem({
    itemId: submittedItem.id,
    externalReference: "BANK-PAYOUT-001"
  });

  const [settledBatch, settledTx, reconciliation] = await Promise.all([
    prisma.settlementBatch.findUniqueOrThrow({ where: { id: batch.id } }),
    prisma.transaction.findUniqueOrThrow({ where: { id: withdrawal.transactionId } }),
    prisma.reconciliationRecord.findUniqueOrThrow({
      where: {
        source_externalReference: {
          source: "BANK",
          externalReference: "BANK-PAYOUT-001"
        }
      }
    })
  ]);
  assert.equal(settledBatch.status, "SETTLED");
  assert.equal(settledTx.status, "COMPLETED");
  assert.equal(reconciliation.status, "MATCHED");
}

async function verifyMtnHttpAdapter() {
  process.env.MTN_MOMO_BASE_URL = "https://sandbox.momodeveloper.mtn.com";
  process.env.MTN_MOMO_COLLECTION_SUBSCRIPTION_KEY = "collection-key";
  process.env.MTN_MOMO_DISBURSEMENT_SUBSCRIPTION_KEY = "disbursement-key";
  process.env.MTN_MOMO_API_USER = "api-user";
  process.env.MTN_MOMO_API_KEY = "api-key";
  process.env.MTN_MOMO_TARGET_ENVIRONMENT = "sandbox";
  process.env.APP_URL = "https://sawapay.example";

  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, init });

    if (url.endsWith("/collection/token/")) {
      return new Response(JSON.stringify({ access_token: "collection-token", expires_in: 3600 }), {
        status: 200,
        headers: { "content-type": "application/json" }
      });
    }
    if (url.endsWith("/disbursement/token/")) {
      return new Response(JSON.stringify({ access_token: "disbursement-token", expires_in: 3600 }), {
        status: 200,
        headers: { "content-type": "application/json" }
      });
    }
    if (url.includes("/collection/v1_0/requesttopay/")) {
      return new Response(JSON.stringify({ status: "SUCCESSFUL" }), {
        status: 200,
        headers: { "content-type": "application/json" }
      });
    }
    if (url.endsWith("/collection/v1_0/requesttopay")) {
      return new Response(null, { status: 202 });
    }
    if (url.includes("/disbursement/v1_0/transfer/")) {
      return new Response(JSON.stringify({ status: "PENDING" }), {
        status: 200,
        headers: { "content-type": "application/json" }
      });
    }
    if (url.endsWith("/disbursement/v1_0/transfer")) {
      return new Response(null, { status: 202 });
    }
    return new Response("not found", { status: 404 });
  }) as typeof fetch;

  try {
    assert.equal(mtnMomoProvider.getStatus().state, "SANDBOX");

    const collection = await mtnMomoProvider.initiateCollection({
      amount: "10",
      currencyCode: "USD",
      payerMsisdnOrAccount: "211900000000",
      reference: "SPX-CI-COLLECT"
    });
    assert.equal(collection.status, "PENDING");
    assert.match(collection.providerReference, /^[0-9a-f-]{36}$/i);

    const collectionPost = calls.find(c => c.url.endsWith("/collection/v1_0/requesttopay"));
    assert.ok(collectionPost);
    const collectionHeaders = collectionPost!.init!.headers as Record<string, string>;
    assert.equal(collectionHeaders["Ocp-Apim-Subscription-Key"], "collection-key");
    assert.ok(String(collectionHeaders["X-Callback-Url"]).includes(encodeURIComponent(collection.providerReference)));

    const collectionStatus = await mtnMomoProvider.getCollectionStatus(collection.providerReference);
    assert.equal(collectionStatus.status, "COMPLETED");

    const payout = await mtnMomoProvider.initiatePayout({
      amount: "5",
      currencyCode: "USD",
      recipientMsisdnOrAccount: "211911111111",
      reference: "SPX-CI-PAYOUT"
    });
    assert.equal(payout.status, "PENDING");

    const payoutStatus = await mtnMomoProvider.getPayoutStatus(payout.providerReference);
    assert.equal(payoutStatus.status, "PENDING");

    const collectionToken = calls.find(c => c.url.endsWith("/collection/token/"));
    assert.ok(collectionToken);
    const basic = (collectionToken!.init!.headers as Record<string,string>).Authorization;
    assert.equal(basic, "Basic " + Buffer.from("api-user:api-key").toString("base64"));
  } finally {
    globalThis.fetch = originalFetch;
  }
}

async function main() {
  await verifyInternalAndBankRails();
  await verifyMtnHttpAdapter();
  console.log("Money rails verification passed.");
}

main()
  .finally(async () => {
    await prisma.$disconnect();
  })
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
