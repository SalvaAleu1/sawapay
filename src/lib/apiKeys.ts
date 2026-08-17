import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/db";
import type { ApplicationEnvironment } from "@prisma/client";

const SALT_ROUNDS = 10;

/**
 * Generates a new API key. The full secret is returned exactly once
 * to the caller (to display to the developer) — only its bcrypt hash
 * and a short display-safe prefix are ever persisted, matching the
 * "never display secret keys after initial generation" rule.
 */
export async function generateApiKey(applicationId: string, environment: ApplicationEnvironment) {
  const envTag = environment === "PRODUCTION" ? "live" : "test";
  const secretBody = crypto.randomBytes(24).toString("base64url");
  const fullSecret = `sk_${envTag}_${secretBody}`;
  const keyPrefix = fullSecret.slice(0, 12);
  const secretHash = await bcrypt.hash(fullSecret, SALT_ROUNDS);

  const record = await prisma.apiKey.create({
    data: {
      applicationId,
      environment,
      keyPrefix,
      secretHash,
      scopes: ["payments:read", "payments:write", "transfers:write", "webhooks:manage"]
    }
  });

  return { id: record.id, fullSecret, keyPrefix };
}

export async function verifyApiKey(fullSecret: string) {
  if (!fullSecret.startsWith("sk_")) return null;
  const prefix = fullSecret.slice(0, 12);

  const candidates = await prisma.apiKey.findMany({
    where: { keyPrefix: prefix, revokedAt: null },
    include: { application: { include: { developer: true } } }
  });

  for (const candidate of candidates) {
    const matches = await bcrypt.compare(fullSecret, candidate.secretHash);
    if (matches) {
      await prisma.apiKey.update({
        where: { id: candidate.id },
        data: { lastUsedAt: new Date() }
      });
      return candidate;
    }
  }
  return null;
}

export async function revokeApiKey(apiKeyId: string) {
  return prisma.apiKey.update({ where: { id: apiKeyId }, data: { revokedAt: new Date() } });
}
