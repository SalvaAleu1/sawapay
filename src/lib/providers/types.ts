// Provider abstraction. Wallet/ledger state is independent of any rail.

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

export interface ProviderOperationStatus {
  status: "PENDING" | "COMPLETED" | "FAILED";
  providerStatus: string;
  providerReference: string;
  raw?: unknown;
}

export interface MoneyMovementProvider {
  key: string;
  displayName: string;
  getStatus(): ProviderStatusInfo;
  initiateCollection(params: InitiateCollectionParams): Promise<InitiateCollectionResult>;
  initiatePayout(params: InitiatePayoutParams): Promise<InitiatePayoutResult>;
  getCollectionStatus(providerReference: string): Promise<ProviderOperationStatus>;
  getPayoutStatus(providerReference: string): Promise<ProviderOperationStatus>;
}

export class ProviderNotConfiguredError extends Error {
  constructor(providerKey: string) {
    super(
      `Payment provider "${providerKey}" is not configured. Add its credentials to your environment variables. SawaPay will not simulate a successful payment for an unconfigured provider.`
    );
    this.name = "ProviderNotConfiguredError";
  }
}

export class ProviderRequestError extends Error {
  readonly statusCode: number;
  readonly responseBody?: string;

  constructor(providerKey: string, statusCode: number, responseBody?: string) {
    super(`${providerKey} request failed with HTTP ${statusCode}.`);
    this.name = "ProviderRequestError";
    this.statusCode = statusCode;
    this.responseBody = responseBody;
  }
}
