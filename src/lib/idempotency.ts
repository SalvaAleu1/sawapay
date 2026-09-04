import crypto from "node:crypto";
import { prisma } from "@/lib/db";

function hashBody(body: unknown): string { return crypto.createHash("sha256").update(JSON.stringify(body ?? {})).digest("hex"); }

/**
 * Idempotency is reserved BEFORE the money-moving handler runs. This matters
 * under concurrent retries: a read-then-create implementation can let two
 * identical requests both enter the ledger before the unique constraint fires.
 */
export async function withIdempotency<T>(
  params: { key: string | null; endpoint: string; applicationId: string; requestBody: unknown },
  handler: () => Promise<{ status: number; body: T }>
): Promise<{ status: number; body: T; replayed: boolean }> {
  if (!params.key) return { ...(await handler()), replayed: false };
  const requestHash = hashBody(params.requestBody);
  const where = { key_endpoint_applicationId: { key: params.key, endpoint: params.endpoint, applicationId: params.applicationId } };

  let existing = await prisma.idempotencyRecord.findUnique({ where });
  if (existing) {
    if (existing.requestHash !== requestHash) {
      const err: Error & { status?: number } = new Error("This Idempotency-Key was already used with a different request body.");
      err.status = 409;
      throw err;
    }
    const body = existing.responseBody as T & { __sawapay_pending__?: boolean };
    if (!body?.__sawapay_pending__) return { status: existing.responseStatus ?? 200, body: existing.responseBody as T, replayed: true };
    for (let attempt = 0; attempt < 30; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 250));
      existing = await prisma.idempotencyRecord.findUnique({ where });
      if (!existing) break;
      const current = existing.responseBody as T & { __sawapay_pending__?: boolean };
      if (!current?.__sawapay_pending__) return { status: existing.responseStatus ?? 200, body: existing.responseBody as T, replayed: true };
    }
    const err: Error & { status?: number } = new Error("An identical request is already being processed. Retry with the same Idempotency-Key.");
    err.status = 409;
    throw err;
  }

  try {
    existing = await prisma.idempotencyRecord.create({
      data: { key: params.key, endpoint: params.endpoint, applicationId: params.applicationId, requestHash, responseBody: { __sawapay_pending__: true }, responseStatus: 102 }
    });
  } catch (error) {
    // Another request won the reservation race. Re-enter through the replay path.
    const raced = await prisma.idempotencyRecord.findUnique({ where });
    if (!raced) throw error;
    if (raced.requestHash !== requestHash) {
      const err: Error & { status?: number } = new Error("This Idempotency-Key was already used with a different request body.");
      err.status = 409;
      throw err;
    }
    for (let attempt = 0; attempt < 30; attempt++) {
      const current = await prisma.idempotencyRecord.findUnique({ where });
      if (current && !(current.responseBody as { __sawapay_pending__?: boolean })?.__sawapay_pending__) return { status: current.responseStatus ?? 200, body: current.responseBody as T, replayed: true };
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    const err: Error & { status?: number } = new Error("An identical request is already being processed. Retry with the same Idempotency-Key.");
    err.status = 409;
    throw err;
  }

  try {
    const result = await handler();
    await prisma.idempotencyRecord.update({ where: { id: existing.id }, data: { responseBody: result.body as object, responseStatus: result.status } });
    return { ...result, replayed: false };
  } catch (error) {
    // A failed handler must not leave a permanent successful-looking key.
    await prisma.idempotencyRecord.delete({ where: { id: existing.id } }).catch(() => undefined);
    throw error;
  }
}
