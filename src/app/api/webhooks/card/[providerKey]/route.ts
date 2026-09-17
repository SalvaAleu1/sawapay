import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { apiError, handleApiError } from "@/lib/apiResponse";
import { getCardProvider } from "@/lib/gateway/card/registry";
import type { CardWebhookEvent } from "@/lib/gateway/card/types";
import { recordCardProviderStateConflict } from "@/lib/gateway/card/anomalies";
import {
  completeCardPaymentFromWebhook,
  markCardPaymentTerminalFromWebhook
} from "@/lib/gateway/card/payments";
import {
  completeCardRefundFromWebhook,
  failCardRefundFromWebhook
} from "@/lib/gateway/card/refunds";
import {
  openCardDispute,
  resolveCardDisputeLost,
  resolveCardDisputeWon
} from "@/lib/gateway/card/disputes";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ providerKey: string }> }
) {
  const { providerKey } = await params;
  const provider = getCardProvider(providerKey);
  if (!provider) {
    return apiError(404, "CARD_PROVIDER_NOT_FOUND", "Card provider webhook is not configured.");
  }

  const rawBody = await req.text();
  let event: CardWebhookEvent;
  try {
    event = await provider.parseAndVerifyWebhook({ rawBody, headers: req.headers });
  } catch (error) {
    console.warn("card provider webhook verification failed", {
      providerKey,
      error: error instanceof Error ? error.message : "unknown"
    });
    return apiError(401, "INVALID_CARD_WEBHOOK", "Card webhook signature or payload is invalid.");
  }

  if (!event.eventId?.trim() || !event.providerReference?.trim()) {
    return apiError(400, "INVALID_CARD_WEBHOOK", "Card webhook is missing required references.");
  }

  try {
    let result: unknown;
    if (event.eventType === "PAYMENT_PENDING") {
      await prisma.providerMovement.updateMany({
        where: {
          providerKey,
          providerReference: event.providerReference,
          flow: "COLLECTION",
          status: { in: ["PENDING", "PROCESSING"] }
        },
        data: {
          status: "PROCESSING",
          providerStatus: event.eventType,
          callbackReceivedAt: new Date()
        }
      });
      result = { outcome: "pending" };
    } else if (event.eventType === "PAYMENT_SUCCEEDED") {
      const existing = await prisma.providerMovement.findFirst({
        where: { providerKey, providerReference: event.providerReference, flow: "COLLECTION" },
        select: { providerStatus: true, transactionId: true, transaction: { select: { status: true } } }
      });
      if (existing?.transaction.status === "COMPLETED") {
        result = { outcome: "already_completed" };
      } else if (existing?.transaction.status === "FAILED" || existing?.transaction.status === "CANCELLED") {
        const caseRecord = await recordCardProviderStateConflict({
          providerKey,
          transactionId: existing.transactionId,
          event
        });
        result = { outcome: "review_required", complianceCaseId: caseRecord?.id ?? null };
      } else if (existing?.providerStatus === "AMOUNT_OR_CURRENCY_MISMATCH") {
        result = { outcome: "review_required" };
      } else {
        result = await completeCardPaymentFromWebhook(providerKey, event);
      }
    } else if (event.eventType === "PAYMENT_FAILED" || event.eventType === "PAYMENT_CANCELLED") {
      result = await markCardPaymentTerminalFromWebhook(providerKey, event);
    } else if (event.eventType === "REFUND_PENDING") {
      await prisma.providerMovement.updateMany({
        where: {
          providerKey,
          providerReference: event.providerReference,
          flow: "PAYOUT",
          status: { in: ["PENDING", "PROCESSING"] }
        },
        data: {
          status: "PROCESSING",
          providerStatus: event.eventType,
          callbackReceivedAt: new Date()
        }
      });
      result = { outcome: "pending" };
    } else if (event.eventType === "REFUND_SUCCEEDED") {
      const existing = await prisma.providerMovement.findFirst({
        where: { providerKey, providerReference: event.providerReference, flow: "PAYOUT" },
        select: { transactionId: true, transaction: { select: { status: true } } }
      });
      if (existing?.transaction.status === "COMPLETED") {
        result = { outcome: "already_completed" };
      } else if (existing?.transaction.status === "FAILED" || existing?.transaction.status === "CANCELLED") {
        const caseRecord = await recordCardProviderStateConflict({
          providerKey,
          transactionId: existing.transactionId,
          event
        });
        result = { outcome: "review_required", complianceCaseId: caseRecord?.id ?? null };
      } else {
        result = await completeCardRefundFromWebhook(providerKey, event);
      }
    } else if (event.eventType === "REFUND_FAILED") {
      const existing = await prisma.providerMovement.findFirst({
        where: { providerKey, providerReference: event.providerReference, flow: "PAYOUT" },
        select: { transaction: { select: { status: true } } }
      });
      if (existing?.transaction.status === "FAILED" || existing?.transaction.status === "CANCELLED") {
        result = { outcome: "already_failed" };
      } else {
        result = await failCardRefundFromWebhook(providerKey, event);
      }
    } else if (event.eventType === "DISPUTE_OPENED") {
      result = await openCardDispute(providerKey, event);
    } else if (event.eventType === "DISPUTE_WON") {
      result = await resolveCardDisputeWon(providerKey, event);
    } else if (event.eventType === "DISPUTE_LOST") {
      result = await resolveCardDisputeLost(providerKey, event);
    } else {
      return apiError(400, "UNSUPPORTED_CARD_EVENT", "Card webhook event type is not supported.");
    }

    return NextResponse.json({ success: true, received: true, result });
  } catch (error) {
    return handleApiError(error);
  }
}
