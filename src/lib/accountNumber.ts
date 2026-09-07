import { prisma } from "@/lib/db";
import type { Prisma, PrismaClient } from "@prisma/client";
import { createPublicReference } from "@/lib/core/ids";

type Tx = Prisma.TransactionClient | PrismaClient;

const COUNTERS = {
  personal_account_number: 99_999,
  business_merchant_code: 9_999
} as const;

async function nextCounterValue(
  tx: Tx,
  counterId: keyof typeof COUNTERS
): Promise<number> {
  const initialValue = COUNTERS[counterId];

  await tx.sequenceCounter.upsert({
    where: { id: counterId },
    update: {},
    create: { id: counterId, value: initialValue }
  });

  const rows = await tx.$queryRaw<{ value: number }[]>`
    UPDATE "SequenceCounter"
    SET "value" = "value" + 1
    WHERE "id" = ${counterId}
    RETURNING "value"
  `;

  const value = rows[0]?.value;
  if (value === undefined) {
    throw new Error("Failed to allocate sequence value for counter " + counterId);
  }
  return value;
}

export async function generatePersonalAccountNumber(tx: Tx = prisma): Promise<string> {
  return "SP" + (await nextCounterValue(tx, "personal_account_number"));
}

export async function generateMerchantCode(tx: Tx = prisma): Promise<string> {
  return "SPM" + (await nextCounterValue(tx, "business_merchant_code"));
}

export function normalizeSawaPayIdentifier(value: string): string {
  return value.trim().toUpperCase().replace(/\s+/g, "");
}

export function isPersonalAccountNumber(value: string): boolean {
  return /^SP\d{6,}$/.test(normalizeSawaPayIdentifier(value));
}

export function isMerchantCode(value: string): boolean {
  return /^SPM\d{5,}$/.test(normalizeSawaPayIdentifier(value));
}

export function generateTransactionReference(): string {
  return createPublicReference("SPX");
}

export function generateJournalReference(): string {
  return createPublicReference("SPJ");
}
