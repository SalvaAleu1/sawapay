import { prisma } from "@/lib/db";
import type { Prisma, PrismaClient } from "@prisma/client";

type Tx = Prisma.TransactionClient | PrismaClient;

/**
 * Atomically increments a named counter and returns the new value.
 * Uses a single UPDATE ... RETURNING statement so concurrent callers
 * can never receive the same number, even under heavy signup load.
 * This must only ever be called from the backend — account numbers
 * are never generated on the frontend.
 */
async function nextCounterValue(tx: Tx, counterId: string): Promise<number> {
  await tx.sequenceCounter.upsert({
    where: { id: counterId },
    update: {},
    create: { id: counterId, value: 100000 }
  });

  const rows = await tx.$queryRaw<{ value: number }[]>`
    UPDATE "SequenceCounter"
    SET "value" = "value" + 1
    WHERE "id" = ${counterId}
    RETURNING "value"
  `;

  const value = rows[0]?.value;
  if (value === undefined) {
    throw new Error(`Failed to allocate sequence value for counter "${counterId}"`);
  }
  return value;
}

export async function generatePersonalAccountNumber(tx: Tx = prisma): Promise<string> {
  const value = await nextCounterValue(tx, "personal_account_number");
  return `SP${value}`;
}

export async function generateMerchantCode(tx: Tx = prisma): Promise<string> {
  const value = await nextCounterValue(tx, "business_merchant_code");
  return `SPM${value}`;
}

export function generateTransactionReference(): string {
  const random = Math.random().toString(36).slice(2, 10).toUpperCase();
  const timestamp = Date.now().toString(36).toUpperCase();
  return `SPX-${timestamp}${random}`;
}
