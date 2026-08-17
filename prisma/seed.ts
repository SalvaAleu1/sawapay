import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import { SUPPORTED_CURRENCIES } from "../src/lib/currency";

const prisma = new PrismaClient();

const SYSTEM_REVENUE_EMAIL = "revenue@sawapay.internal";

async function main() {
  console.log("Seeding currencies...");
  for (const currency of SUPPORTED_CURRENCIES) {
    await prisma.currency.upsert({
      where: { code: currency.code },
      update: {
        name: currency.name,
        symbol: currency.symbol,
        decimals: currency.decimals,
        isSettlement: Boolean(currency.isSettlement)
      },
      create: {
        code: currency.code,
        name: currency.name,
        symbol: currency.symbol,
        decimals: currency.decimals,
        isSettlement: Boolean(currency.isSettlement)
      }
    });
  }

  console.log("Registering payment provider configs (all NOT_CONFIGURED until real credentials exist)...");
  await prisma.paymentProviderConfig.upsert({
    where: { key: "mtn_momo" },
    update: {},
    create: { key: "mtn_momo", kind: "MOBILE_MONEY", displayName: "MTN Mobile Money", status: "NOT_CONFIGURED" }
  });
  await prisma.paymentProviderConfig.upsert({
    where: { key: "bank_generic" },
    update: {},
    create: { key: "bank_generic", kind: "BANK", displayName: "Bank Settlement", status: "NOT_CONFIGURED" }
  });

  console.log("Creating SawaPay system revenue account...");
  const revenuePasswordHash = await bcrypt.hash(crypto.randomUUID(), 12);
  const revenueUser = await prisma.user.upsert({
    where: { email: SYSTEM_REVENUE_EMAIL },
    update: {},
    create: {
      email: SYSTEM_REVENUE_EMAIL,
      fullName: "SawaPay Revenue Account",
      passwordHash: revenuePasswordHash,
      accountType: "BUSINESS",
      status: "ACTIVE",
      emailVerifiedAt: new Date()
    }
  });
  await prisma.wallet.upsert({
    where: { userId: revenueUser.id },
    update: {},
    create: { userId: revenueUser.id }
  });

  const adminEmail = process.env.SEED_ADMIN_EMAIL;
  const adminPassword = process.env.SEED_ADMIN_PASSWORD;
  if (adminEmail && adminPassword) {
    console.log(`Creating first super admin (${adminEmail})...`);
    const passwordHash = await bcrypt.hash(adminPassword, 12);
    await prisma.adminUser.upsert({
      where: { email: adminEmail },
      update: {},
      create: {
        email: adminEmail,
        passwordHash,
        fullName: "SawaPay Super Admin",
        role: "SUPER_ADMIN"
      }
    });
  } else {
    console.warn(
      "SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD not set — skipped creating an initial admin. " +
        "Set them in your environment and re-run `npm run db:seed`."
    );
  }

  console.log("Seed complete.");
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
