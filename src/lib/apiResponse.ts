import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { LedgerError } from "@/lib/ledger";
import { ApiAuthError } from "@/lib/apiAuth";
import { ProviderNotConfiguredError } from "@/lib/providers/types";

export function apiError(status: number, code: string, message: string) {
  return NextResponse.json({ success: false, error: { code, message } }, { status });
}

export function apiSuccess<T>(data: T, status = 200) {
  return NextResponse.json({ success: true, data }, { status });
}

/**
 * Maps a thrown error to a well-formed API error response without
 * ever leaking internal stack traces or implementation details
 * (spec section 57 & 72).
 */
export function handleApiError(err: unknown) {
  if (err instanceof ZodError) {
    return apiError(400, "VALIDATION_ERROR", err.errors.map((e) => e.message).join("; "));
  }
  if (err instanceof LedgerError) {
    const statusByCode: Record<string, number> = {
      INSUFFICIENT_BALANCE: 402,
      RECIPIENT_NOT_FOUND: 404,
      MERCHANT_NOT_FOUND: 404,
      SENDER_NOT_FOUND: 404,
      CHECKOUT_NOT_FOUND: 404,
      CARD_PAYMENT_NOT_FOUND: 404,
      CARD_REFUND_NOT_FOUND: 404,
      CARD_DISPUTE_NOT_FOUND: 404,
      DAILY_LIMIT_EXCEEDED: 422,
      INVALID_RECIPIENT: 422,
      INVALID_AMOUNT: 422,
      REFUND_EXCEEDS_REMAINING: 422,
      CHECKOUT_EXPIRED: 410,
      CHECKOUT_ALREADY_PAID: 409,
      CARD_PAYMENT_IN_PROGRESS: 409,
      PAYMENT_ALREADY_CAPTURED: 409,
      PAYMENT_NOT_VOIDABLE: 409,
      CARD_DISPUTE_ALREADY_RESOLVED: 409,
      REFUND_FORBIDDEN: 403,
      VOID_FORBIDDEN: 403,
      RATE_LIMITED: 429,
      CARD_ROUTE_UNAVAILABLE: 503,
      CARD_PROVIDER_UNAVAILABLE: 503,
      CARD_PROVIDER_ERROR: 503,
      PROVIDER_NOT_CONFIGURED: 503
    };
    return apiError(statusByCode[err.code] ?? 400, err.code, err.message);
  }
  if (err instanceof ApiAuthError) {
    return apiError(err.status, err.code, err.message);
  }
  if (err instanceof ProviderNotConfiguredError) {
    return apiError(503, "PROVIDER_NOT_CONFIGURED", err.message);
  }
  if (err instanceof Error && err.message === "UNAUTHENTICATED") {
    return apiError(401, "UNAUTHENTICATED", "Sign in required");
  }
  if (err instanceof Error && err.message === "FORBIDDEN") {
    return apiError(403, "FORBIDDEN", "You do not have permission to perform this action");
  }
  if (err instanceof Error && "status" in err && typeof (err as { status?: unknown }).status === "number") {
    return apiError((err as { status: number }).status, "IDEMPOTENCY_KEY_CONFLICT", err.message);
  }

  console.error(err);
  return apiError(500, "INTERNAL_ERROR", "Something went wrong. Please try again.");
}
