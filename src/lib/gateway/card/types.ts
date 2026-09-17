import "server-only";
import type { ProviderStatusInfo } from "@/lib/providers/types";

export type CardPaymentEventType =
  | "PAYMENT_PENDING"
  | "PAYMENT_SUCCEEDED"
  | "PAYMENT_FAILED"
  | "PAYMENT_CANCELLED";

export interface HostedCardCheckoutInput {
  checkoutSessionId: string;
  amount: string;
  currencyCode: string;
  merchantReference: string;
  merchantName: string;
  returnUrl: string;
  cancelUrl: string;
  webhookUrl: string;
}

export interface HostedCardCheckoutResult {
  providerReference: string;
  redirectUrl: string;
  expiresAt?: Date;
}

export interface CardWebhookEvent {
  eventId: string;
  eventType: CardPaymentEventType;
  checkoutSessionId: string;
  providerReference: string;
  amount?: string;
  currencyCode?: string;
  failureReason?: string;
  cardBrand?: string;
  cardLast4?: string;
  raw?: unknown;
}

export interface CardWebhookInput {
  rawBody: string;
  headers: Headers;
}

/**
 * Contract for upstream card acquirers/processors.
 *
 * SawaPay deliberately delegates card-data collection to the provider's
 * hosted/tokenized surface. Implementations must never require PAN or CVV
 * to pass through a SawaPay route handler or Server Action.
 */
export interface HostedCardProvider {
  key: string;
  displayName: string;
  getStatus(): ProviderStatusInfo;
  createHostedCheckout(input: HostedCardCheckoutInput): Promise<HostedCardCheckoutResult>;
  parseAndVerifyWebhook(input: CardWebhookInput): Promise<CardWebhookEvent>;
}
