import "server-only";
import type { ProviderStatusInfo } from "@/lib/providers/types";

export type CardPaymentEventType =
  | "PAYMENT_PENDING"
  | "PAYMENT_SUCCEEDED"
  | "PAYMENT_FAILED"
  | "PAYMENT_CANCELLED"
  | "REFUND_PENDING"
  | "REFUND_SUCCEEDED"
  | "REFUND_FAILED"
  | "DISPUTE_OPENED"
  | "DISPUTE_WON"
  | "DISPUTE_LOST";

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

export interface CardRefundInput {
  originalProviderReference: string;
  amount: string;
  currencyCode: string;
  merchantReference: string;
}

export interface CardRefundResult {
  providerReference: string;
  status: "PENDING" | "SUCCEEDED";
}

export interface CardVoidInput {
  providerReference: string;
  merchantReference: string;
}

export interface CardVoidResult {
  status: "PENDING" | "CANCELLED";
}

export interface CardWebhookEvent {
  eventId: string;
  eventType: CardPaymentEventType;
  /**
   * Provider reference for the resource represented by this event. For payment
   * events this is the payment reference; for refund/dispute events this is the
   * refund or dispute reference.
   */
  providerReference: string;
  /** Original payment reference for refund and dispute events. */
  relatedProviderReference?: string;
  checkoutSessionId?: string;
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
 * hosted/tokenized surface. Implementations must never require PAN, CVV or
 * un-tokenized track data to pass through a SawaPay route handler or Server
 * Action. Only non-sensitive display data such as brand and last four digits
 * may be returned to SawaPay after authorization.
 */
export interface HostedCardProvider {
  key: string;
  displayName: string;
  getStatus(): ProviderStatusInfo;
  createHostedCheckout(input: HostedCardCheckoutInput): Promise<HostedCardCheckoutResult>;
  createRefund(input: CardRefundInput): Promise<CardRefundResult>;
  voidPayment?(input: CardVoidInput): Promise<CardVoidResult>;
  parseAndVerifyWebhook(input: CardWebhookInput): Promise<CardWebhookEvent>;
}
