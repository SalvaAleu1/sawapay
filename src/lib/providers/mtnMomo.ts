import crypto from "node:crypto";
import type {
  MoneyMovementProvider,
  InitiateCollectionParams,
  InitiateCollectionResult,
  InitiatePayoutParams,
  InitiatePayoutResult,
  ProviderOperationStatus,
  ProviderStatusInfo
} from "@/lib/providers/types";
import {
  ProviderNotConfiguredError,
  ProviderRequestError
} from "@/lib/providers/types";

type Product = "collection" | "disbursement";

interface CachedToken {
  value: string;
  expiresAt: number;
}

const tokenCache = new Map<Product, CachedToken>();

function baseUrl() {
  return (process.env.MTN_MOMO_BASE_URL || "https://sandbox.momodeveloper.mtn.com").replace(/\/$/, "");
}

function subscriptionKey(product: Product) {
  return product === "collection"
    ? process.env.MTN_MOMO_COLLECTION_SUBSCRIPTION_KEY || process.env.MTN_MOMO_SUBSCRIPTION_KEY
    : process.env.MTN_MOMO_DISBURSEMENT_SUBSCRIPTION_KEY || process.env.MTN_MOMO_SUBSCRIPTION_KEY;
}

function isConfigured(product: Product): boolean {
  return Boolean(
    subscriptionKey(product) &&
      process.env.MTN_MOMO_API_USER &&
      process.env.MTN_MOMO_API_KEY &&
      process.env.MTN_MOMO_TARGET_ENVIRONMENT
  );
}

function callbackUrl(providerReference: string, flow: "COLLECTION" | "PAYOUT") {
  const appUrl = process.env.APP_URL?.replace(/\/$/, "");
  if (!appUrl) return undefined;
  return `${appUrl}/api/webhooks/mtn-momo?reference=${encodeURIComponent(providerReference)}&flow=${flow}`;
}

async function parseBody(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

async function request(
  product: Product,
  path: string,
  init: RequestInit,
  providerReference?: string
): Promise<{ response: Response; body: unknown }> {
  const key = subscriptionKey(product);
  if (!key || !isConfigured(product)) {
    throw new ProviderNotConfiguredError("mtn_momo");
  }

  const response = await fetch(`${baseUrl()}/${product}${path}`, {
    ...init,
    headers: {
      "Ocp-Apim-Subscription-Key": key,
      ...(init.headers || {})
    },
    signal: AbortSignal.timeout(15_000)
  });

  const body = await parseBody(response);
  if (!response.ok) {
    throw new ProviderRequestError(
      "mtn_momo",
      response.status,
      typeof body === "string" ? body : JSON.stringify(body)
    );
  }

  return { response, body };
}

async function accessToken(product: Product): Promise<string> {
  const cached = tokenCache.get(product);
  if (cached && cached.expiresAt > Date.now() + 30_000) return cached.value;

  if (!isConfigured(product)) throw new ProviderNotConfiguredError("mtn_momo");

  const apiUser = process.env.MTN_MOMO_API_USER!;
  const apiKey = process.env.MTN_MOMO_API_KEY!;
  const auth = Buffer.from(`${apiUser}:${apiKey}`).toString("base64");

  const { body } = await request(product, "/token/", {
    method: "POST",
    headers: { Authorization: `Basic ${auth}` }
  });

  const token = (body as { access_token?: string; expires_in?: number } | null)?.access_token;
  const expiresIn = Number((body as { expires_in?: number } | null)?.expires_in ?? 3600);
  if (!token) throw new Error("MTN MoMo token response did not contain access_token.");

  tokenCache.set(product, {
    value: token,
    expiresAt: Date.now() + Math.max(expiresIn, 60) * 1000
  });
  return token;
}

function headers(
  token: string,
  providerReference: string,
  flow: "COLLECTION" | "PAYOUT"
): Record<string, string> {
  const callback = callbackUrl(providerReference, flow);
  return {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
    "X-Reference-Id": providerReference,
    "X-Target-Environment": process.env.MTN_MOMO_TARGET_ENVIRONMENT!,
    ...(callback ? { "X-Callback-Url": callback } : {})
  };
}

function optionalTransferType() {
  const value = process.env.MTN_MOMO_TRANSFER_TYPE?.trim();
  return value ? { transferType: value } : {};
}

function normalizeProviderStatus(
  providerReference: string,
  raw: unknown
): ProviderOperationStatus {
  const providerStatus = String(
    (raw as { status?: string } | null)?.status ?? "UNKNOWN"
  ).toUpperCase();

  return {
    providerReference,
    providerStatus,
    status:
      providerStatus === "SUCCESSFUL"
        ? "COMPLETED"
        : providerStatus === "FAILED"
          ? "FAILED"
          : "PENDING",
    raw
  };
}

async function status(
  product: Product,
  operationPath: string,
  providerReference: string
) {
  const token = await accessToken(product);
  const { body } = await request(product, `${operationPath}/${providerReference}`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      "X-Target-Environment": process.env.MTN_MOMO_TARGET_ENVIRONMENT!
    }
  });
  return normalizeProviderStatus(providerReference, body);
}

export const mtnMomoProvider: MoneyMovementProvider = {
  key: "mtn_momo",
  displayName: "MTN Mobile Money",

  getStatus(): ProviderStatusInfo {
    const configured = isConfigured("collection") || isConfigured("disbursement");
    if (!configured) {
      return {
        key: "mtn_momo",
        displayName: "MTN Mobile Money",
        state: "NOT_CONFIGURED",
        reason: "MTN MoMo API user/key, target environment and product subscription key are required."
      };
    }
    const live = process.env.MTN_MOMO_TARGET_ENVIRONMENT !== "sandbox";
    return {
      key: "mtn_momo",
      displayName: "MTN Mobile Money",
      state: live ? "LIVE" : "SANDBOX"
    };
  },

  async initiateCollection(params: InitiateCollectionParams): Promise<InitiateCollectionResult> {
    const token = await accessToken("collection");
    const providerReference = crypto.randomUUID();
    const narration = params.narration || "SawaPay wallet funding";

    const { body } = await request(
      "collection",
      "/v1_0/requesttopay",
      {
        method: "POST",
        headers: headers(token, providerReference, "COLLECTION"),
        body: JSON.stringify({
          amount: params.amount,
          currency: params.currencyCode,
          externalId: params.reference,
          payer: {
            partyIdType: "MSISDN",
            partyId: params.payerMsisdnOrAccount
          },
          payerMessage: narration,
          payeeNote: narration,
          ...optionalTransferType()
        })
      },
      providerReference
    );

    return { providerReference, status: "PENDING", raw: body };
  },

  async initiatePayout(params: InitiatePayoutParams): Promise<InitiatePayoutResult> {
    const token = await accessToken("disbursement");
    const providerReference = crypto.randomUUID();
    const narration = params.narration || "SawaPay payout";

    const { body } = await request(
      "disbursement",
      "/v1_0/transfer",
      {
        method: "POST",
        headers: headers(token, providerReference, "PAYOUT"),
        body: JSON.stringify({
          amount: params.amount,
          currency: params.currencyCode,
          externalId: params.reference,
          payee: {
            partyIdType: "MSISDN",
            partyId: params.recipientMsisdnOrAccount
          },
          payerMessage: narration,
          payeeNote: narration,
          ...optionalTransferType()
        })
      },
      providerReference
    );

    return { providerReference, status: "PENDING", raw: body };
  },

  getCollectionStatus(providerReference: string) {
    return status("collection", "/v1_0/requesttopay", providerReference);
  },

  getPayoutStatus(providerReference: string) {
    return status("disbursement", "/v1_0/transfer", providerReference);
  }
};
