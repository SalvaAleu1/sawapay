import crypto from "node:crypto";
import type { NextRequest } from "next/server";

export function verifyInternalBearer(req: NextRequest, expected: string | undefined, minLength = 32) {
  const supplied = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  const secret = expected?.trim() ?? "";
  if (secret.length < minLength || supplied.length !== secret.length) return false;
  return crypto.timingSafeEqual(Buffer.from(supplied), Buffer.from(secret));
}
