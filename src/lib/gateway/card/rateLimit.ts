import "server-only";
import type { NextRequest } from "next/server";
import { consumeRateLimit } from "@/lib/security/rateLimit";
import { LedgerError } from "@/lib/financial/errors";

function requestIdentity(req: NextRequest) {
  const cf = req.headers.get("cf-connecting-ip")?.trim();
  if (cf) return cf;
  const forwarded = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (forwarded) return forwarded;
  return "unknown";
}

export async function enforceCardInitiationRateLimit(
  req: NextRequest,
  resourceId: string
) {
  const result = await consumeRateLimit({
    scope: "public_card_checkout_start",
    key: `${requestIdentity(req)}\0${resourceId}`,
    limit: 10,
    windowSeconds: 60
  });
  if (!result.allowed) {
    throw new LedgerError(
      "RATE_LIMITED",
      `Too many card checkout attempts. Try again in ${result.retryAfterSeconds} seconds.`
    );
  }
  return result;
}
