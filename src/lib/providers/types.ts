// Provider abstraction (spec section 17 & 62). SawaPay's wallet/ledger
// is fully decoupled from any specific payment rail. A provider is
// only ever reported as connected/live when real credentials are
// present in the environment — it is never simulated in production.

export type ProviderConnectionState = "NOT_CONFIGURED" | "SANDBOX" | "LIVE";

export interface ProviderStatusInfo {
  key: string;
  displayName: string;
  state: ProviderConnectionState;
  reason?: string;
}

export interface InitiateCollectionParams {
  amount: string;
  currencyCode: string;
  payerMsisdnOrAccount: string;
  reference: string;
  narration?: string;
}

export interface InitiateCollectionResult {
  providerReference: string;
  status: "PENDING" | "FAILED";
  raw?: unknown;
}

export interface InitiatePayoutParams {
  amount: string;
  currencyCode: string;
  recipientMsisdnOrAccount: string;
  reference: string;
  narration?: string;
}

export interface InitiatePayoutResult {
  providerReference: string;
  status: "PENDING" | "FAILED";
  raw?: unknown;
}

/** A provider that can move money in (deposit/collection) or out (withdrawal/payout). */
export interface MoneyMovementProvider {
  key: string;
  displayName: string;
  getStatus(): ProviderStatusInfo;
  initiateCollection(params: InitiateCollectionParams): Promise<InitiateCollectionResult>;
  initiatePayout(params: InitiatePayoutParams): Promise<InitiatePayoutResult>;
  /** Verifies an inbound webhook/callback signature before it is trusted. */
  verifyCallbackSignature(rawBody: string, signatureHeader: string | null): boolean;
}

export class ProviderNotConfiguredError extends Error {
  constructor(providerKey: string) {
    super(
      `Payment provider "${providerKey}" is not configured. Add its credentials to your ` +
        `environment variables (see .env.example) to enable it. SawaPay will not simulate ` +
        `a successful payment for an unconfigured provider.`
    );
    this.name = "ProviderNotConfiguredError";
  }
}
