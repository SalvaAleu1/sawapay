import "server-only";
import crypto from "node:crypto";
import type { AuthTokenPurpose } from "@prisma/client";
import { prisma } from "@/lib/db";

function hash(raw: string): string {
  return crypto.createHash("sha256").update(raw).digest("hex");
}

export async function issueAuthToken(
  userId: string,
  purpose: AuthTokenPurpose,
  ttlMinutes: number
): Promise<string> {
  const raw = crypto.randomBytes(32).toString("base64url");
  await prisma.$transaction(async (tx) => {
    await tx.authToken.deleteMany({
      where: { userId, purpose, usedAt: null }
    });
    await tx.authToken.create({
      data: {
        userId,
        purpose,
        tokenHash: hash(raw),
        expiresAt: new Date(Date.now() + ttlMinutes * 60_000)
      }
    });
  });
  return raw;
}

export async function consumeAuthToken(
  raw: string,
  purpose: AuthTokenPurpose
): Promise<string | null> {
  if (!raw) return null;
  return prisma.$transaction(async (tx) => {
    const token = await tx.authToken.findUnique({ where: { tokenHash: hash(raw) } });
    if (!token || token.purpose !== purpose || token.usedAt || token.expiresAt <= new Date()) {
      return null;
    }
    const updated = await tx.authToken.updateMany({
      where: { id: token.id, usedAt: null },
      data: { usedAt: new Date() }
    });
    return updated.count === 1 ? token.userId : null;
  });
}
