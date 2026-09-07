import "server-only";
import crypto from "node:crypto";
import { prisma } from "@/lib/db";
import { getServerEnv } from "@/lib/config/env";

export interface RateLimitInput {
  scope: string;
  key: string;
  limit: number;
  windowSeconds: number;
}

export interface RateLimitResult {
  allowed: boolean;
  count: number;
  remaining: number;
  resetAt: Date;
  retryAfterSeconds: number;
}

function windowStart(now: Date, windowSeconds: number) {
  const widthMs = windowSeconds * 1000;
  return new Date(Math.floor(now.getTime() / widthMs) * widthMs);
}

function hashKey(scope: string, key: string) {
  return crypto
    .createHmac("sha256", getServerEnv().AUTH_SECRET)
    .update(scope + "\0" + key)
    .digest("hex");
}

export async function consumeRateLimit(
  input: RateLimitInput,
  now = new Date()
): Promise<RateLimitResult> {
  if (!Number.isInteger(input.limit) || input.limit < 1) {
    throw new Error("Rate limit must be a positive integer.");
  }
  if (!Number.isInteger(input.windowSeconds) || input.windowSeconds < 1) {
    throw new Error("Rate-limit window must be a positive integer.");
  }

  const start = windowStart(now, input.windowSeconds);
  const resetAt = new Date(start.getTime() + input.windowSeconds * 1000);
  const keyHash = hashKey(input.scope, input.key);

  const bucket = await prisma.rateLimitBucket.upsert({
    where: {
      scope_keyHash_windowStart: {
        scope: input.scope,
        keyHash,
        windowStart: start
      }
    },
    create: {
      scope: input.scope,
      keyHash,
      windowStart: start,
      count: 1,
      expiresAt: new Date(resetAt.getTime() + input.windowSeconds * 1000)
    },
    update: {
      count: { increment: 1 },
      expiresAt: new Date(resetAt.getTime() + input.windowSeconds * 1000)
    }
  });

  if (bucket.count === 1) {
    await prisma.rateLimitBucket.deleteMany({
      where: {
        expiresAt: { lt: now },
        id: { not: bucket.id }
      }
    });
  }

  const allowed = bucket.count <= input.limit;
  return {
    allowed,
    count: bucket.count,
    remaining: Math.max(0, input.limit - bucket.count),
    resetAt,
    retryAfterSeconds: allowed
      ? 0
      : Math.max(1, Math.ceil((resetAt.getTime() - now.getTime()) / 1000))
  };
}
