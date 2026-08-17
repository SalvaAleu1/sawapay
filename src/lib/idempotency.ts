import crypto from "node:crypto";
import { prisma } from "@/lib/db";

function hashBody(body: unknown): string {
  return crypto.createHash("sha256").update(JSON.stringify(body ?? {})).digest("hex");
}

/**
 * Ensures a POST /api/v1/* request with the same Idempotency-Key,
 * endpoint, and application returns the exact same response instead
 * of creating a duplicate financial operation. If the same key is
 * reused with a DIFFERENT request body, this rejects the request —
 * a stale/reused key must never silently apply to new parameters.
 */
export async function withIdempotency<T>(
  params: { key: string | null; endpoint: string; applicationId: string; requestBody: unknown },
  handler: () => Promise<{ status: number; body: T }>
): Promise<{ status: number; body: T; replayed: boolean }> {
  if (!params.key) {
    const result = await handler();
    return { ...result, replayed: false };
  }

  const requestHash = hashBody(params.requestBody);

  const existing = await prisma.idempotencyRecord.findUnique({
    where: {
      key_endpoint_applicationId: {
        key: params.key,
        endpoint: params.endpoint,
        applicationId: params.applicationId
      }
    }
  });

  if (existing) {
    if (existing.requestHash !== requestHash) {
      const err: Error & { status?: number } = new Error(
        "This Idempotency-Key was already used with a different request body."
      );
      err.status = 409;
      throw err;
    }
    return {
      status: existing.responseStatus ?? 200,
      body: existing.responseBody as T,
      replayed: true
    };
  }

  const result = await handler();

  await prisma.idempotencyRecord.create({
    data: {
      key: params.key,
      endpoint: params.endpoint,
      applicationId: params.applicationId,
      requestHash,
      responseBody: result.body as object,
      responseStatus: result.status
    }
  });

  return { ...result, replayed: false };
}
