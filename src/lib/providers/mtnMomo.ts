import crypto from "node:crypto";
import type {
  MoneyMovementProvider,
  InitiateCollectionParams,
  InitiateCollectionResult,
  InitiatePayoutParams,
  InitiatePayoutResult,
  ProviderStatusInfo
} from "@/lib/providers/types";
import { ProviderNotConfiguredError } from "@/lib/providers/types";

function isConfigured(): boolean {
  return Boolean(
    process.env.MTN_MOMO_BASE_URL &&
      process.env.MTN_MOMO_SUBSCRIPTION_KEY &&
      process.env.MTN_MOMO_API_USER &&
      process.env.MTN_MOMO_API_KEY
  );
}

/**
 * Adapter for the MTN Mobile Money (MoMo) Open API — the priority
 * mobile-money integration for South Sudan (spec section 17).
 *
 * This adapter implements the request shape MTN's Collections/
 * Disbursements APIs expect, but it will not attempt any network
 * call until real credentials are present. Until then every method
 * throws ProviderNotConfiguredError rather than pretending success.
 */
export const mtnMomoProvider: MoneyMovementProvider = {
  key: "mtn_momo",
  displayName: "MTN Mobile Money",

  getStatus(): ProviderStatusInfo {
    if (!isConfigured()) {
      return {
        key: "mtn_momo",
        displayName: "MTN Mobile Money",
        state: "NOT_CONFIGURED",
        reason: "MTN_MOMO_* environment variables are not set."
      };
    }
    const isLive = process.env.MTN_MOMO_TARGET_ENVIRONMENT === "mtnsouthsudan";
    return {
      key: "mtn_momo",
      displayName: "MTN Mobile Money",
      state: isLive ? "LIVE" : "SANDBOX"
    };
  },

  async initiateCollection(params: InitiateCollectionParams): Promise<InitiateCollectionResult> {
    if (!isConfigured()) throw new ProviderNotConfiguredError("mtn_momo");

    // Real integration point: MTN "Request to Pay" (Collections API).
    // POST {MTN_MOMO_BASE_URL}/collection/v1_0/requesttopay
    // Headers: Authorization (OAuth2 bearer via /token), X-Reference-Id,
    // X-Target-Environment, Ocp-Apim-Subscription-Key.
    // This scaffold intentionally does not perform the fetch() here —
    // wire it up once sandbox/production credentials are confirmed and
    // tested against MTN's actual API, then remove this comment.
    throw new Error(
      "MTN MoMo credentials are present but the HTTP integration has not been wired up yet. " +
        "Implement the requesttopay call in src/lib/providers/mtnMomo.ts."
    );
  },

  async initiatePayout(params: InitiatePayoutParams): Promise<InitiatePayoutResult> {
    if (!isConfigured()) throw new ProviderNotConfiguredError("mtn_momo");
    throw new Error(
      "MTN MoMo credentials are present but the HTTP integration has not been wired up yet. " +
        "Implement the disbursement transfer call in src/lib/providers/mtnMomo.ts."
    );
  },

  verifyCallbackSignature(rawBody: string, signatureHeader: string | null): boolean {
    const secret = process.env.MTN_MOMO_CALLBACK_SECRET;
    if (!secret || !signatureHeader) return false;
    const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
    try {
      return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signatureHeader));
    } catch {
      return false;
    }
  }
};
