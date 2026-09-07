import assert from "node:assert/strict";
import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";
import { Decimal } from "@prisma/client/runtime/library";
import { payPaymentLink } from "../src/lib/paymentLinks";
import { refundMerchantPayment } from "../src/lib/refunds";
import { encodeMerchantQrMatrix } from "../src/lib/qr";

const prisma = new PrismaClient();

async function main() {
  const suffix = crypto.randomUUID().slice(0, 8);
  await prisma.riskRule.updateMany({ data: { isActive: false } });
  const admin = await prisma.adminUser.create({
    data: {
      email: "merchant-tools-admin-" + suffix + "@sawapay.test",
      passwordHash: await bcrypt.hash("CI-Only-Password-123!", 10),
      fullName: "Merchant Tools Admin",
      role: "SUPER_ADMIN"
    }
  });
  for (const currency of [
    { code: "USD", name: "US Dollar", symbol: "$", decimals: 2, isSettlement: true },
    { code: "SSP", name: "South Sudanese Pound", symbol: "SSP", decimals: 2, isSettlement: false }
  ]) {
    await prisma.currency.upsert({ where: { code: currency.code }, update: {}, create: currency });
  }
  await prisma.exchangeRate.updateMany({
    where: { baseCurrencyCode: "SSP", quoteCurrencyCode: "USD", isActive: true },
    data: { isActive: false }
  });
  await prisma.exchangeRate.create({
    data: {
      baseCurrencyCode: "SSP",
      quoteCurrencyCode: "USD",
      buyRate: new Decimal("0.001"),
      sellRate: new Decimal("0.0011"),
      setByAdminId: admin.id
    }
  });
  await prisma.pricingRule.create({
    data: {
      name: "merchant-tools-ci-" + suffix,
      operation: "MERCHANT_PAYMENT",
      currencyCode: "SSP",
      countryCode: "SS",
      networkCostBps: 0,
      operationalCostBps: 0,
      operationalCostFlat: 0,
      riskBufferMaxBps: 0,
      marginBps: 0,
      minimumEffectiveBps: 0,
      maximumEffectiveBps: 1000,
      chargeMode: "SENDER_ADDED",
      priority: 9999
    }
  });

  const merchant = await prisma.user.create({
    data: {
      email: "merchant-" + suffix + "@sawapay.test",
      passwordHash: await bcrypt.hash("Password-12345!", 10),
      fullName: "Test Merchant",
      accountType: "BUSINESS",
      status: "ACTIVE",
      countryCode: "SS",
      businessAccount: {
        create: {
          legalBusinessName: "Test Merchant " + suffix,
          registrationCountry: "SS",
          kybStatus: "APPROVED",
          merchantCode: "SPM9" + Date.now().toString().slice(-7)
        }
      },
      wallets: { create: { balances: { create: { currencyCode: "SSP", balance: new Decimal(0) } } } }
    },
    include: { businessAccount: true }
  });
  const payer = await prisma.user.create({
    data: {
      email: "payer-" + suffix + "@sawapay.test",
      passwordHash: await bcrypt.hash("Password-12345!", 10),
      fullName: "Test Payer",
      accountType: "PERSONAL",
      status: "ACTIVE",
      countryCode: "SS",
      personalAccount: { create: { accountNumber: "SP9" + Date.now().toString().slice(-8) } },
      wallets: { create: { balances: { create: { currencyCode: "SSP", balance: new Decimal(1000) } } } }
    }
  });

  const link = await prisma.paymentLink.create({
    data: {
      businessAccountId: merchant.businessAccount!.id,
      slug: "ci-" + suffix,
      title: "CI payment",
      amount: new Decimal(100),
      currencyCode: "SSP"
    }
  });

  const attempt = crypto.randomUUID();
  const first = await payPaymentLink({ slug: link.slug, payerUserId: payer.id, attemptId: attempt });
  const replay = await payPaymentLink({ slug: link.slug, payerUserId: payer.id, attemptId: attempt });
  assert.equal(first.transactionId, replay.transactionId);
  assert.equal(await prisma.paymentLinkPayment.count({ where: { paymentLinkId: link.id } }), 1);

  let payerWallet = await prisma.wallet.findUniqueOrThrow({ where: { userId: payer.id }, include: { balances: true } });
  let merchantWallet = await prisma.wallet.findUniqueOrThrow({ where: { userId: merchant.id }, include: { balances: true } });
  assert.equal(payerWallet.balances.find((b) => b.currencyCode === "SSP")?.balance.toString(), "900");
  assert.equal(merchantWallet.balances.find((b) => b.currencyCode === "SSP")?.balance.toString(), "100");

  const partial = await refundMerchantPayment({
    businessOwnerUserId: merchant.id,
    originalTransactionId: first.transactionId,
    amount: "40",
    reason: "Partial CI refund",
    idempotencyKey: "refund-" + suffix + "-1"
  });
  assert.equal(partial.remainingRefundable, "60");

  const final = await refundMerchantPayment({
    businessOwnerUserId: merchant.id,
    originalTransactionId: first.transactionId,
    amount: "60",
    reason: "Final CI refund",
    idempotencyKey: "refund-" + suffix + "-2"
  });
  assert.equal(final.remainingRefundable, "0");
  assert.equal(await prisma.refund.count({ where: { originalTransactionId: first.transactionId } }), 2);

  const journal = await prisma.journalEntry.findFirstOrThrow({
    where: { transactionId: partial.transactionId },
    include: { lines: true }
  });
  assert.equal(journal.status, "POSTED");
  assert.equal(journal.lines.length, 2);

  payerWallet = await prisma.wallet.findUniqueOrThrow({ where: { userId: payer.id }, include: { balances: true } });
  merchantWallet = await prisma.wallet.findUniqueOrThrow({ where: { userId: merchant.id }, include: { balances: true } });
  assert.equal(payerWallet.balances.find((b) => b.currencyCode === "SSP")?.balance.toString(), "1000");
  assert.equal(merchantWallet.balances.find((b) => b.currencyCode === "SSP")?.balance.toString(), "0");

  let overRefundBlocked = false;
  try {
    await refundMerchantPayment({
      businessOwnerUserId: merchant.id,
      originalTransactionId: first.transactionId,
      amount: "1",
      idempotencyKey: "refund-" + suffix + "-3"
    });
  } catch {
    overRefundBlocked = true;
  }
  assert.equal(overRefundBlocked, true);

  const matrix = encodeMerchantQrMatrix("https://sawapay.example/m/SPM10001");
  const bits = matrix.flat().map((value) => value ? "1" : "0").join("");
  assert.equal(
    crypto.createHash("sha256").update(bits).digest("hex"),
    "3f9f269b8f44d4293990f7ffcdefe6a565c7b452a2f0ecebea62273b7c66d0e3"
  );
  assert.equal(matrix.flat().filter(Boolean).length, 702);
  console.log("Phase 22-24 payment links, merchant QR, and refund verification passed.");
}

main().finally(async () => prisma.$disconnect());
