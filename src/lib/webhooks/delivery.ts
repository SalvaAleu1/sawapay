import crypto from "node:crypto";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";

const MAX_ATTEMPTS = 6;
const TIMEOUT_MS = 10_000;

function signPayload(secret: string, timestamp: string, body: string) {
  return crypto.createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex");
}

function assertSafeWebhookUrl(raw: string) {
  const url = new URL(raw);
  if (url.protocol !== "https:") throw new Error("Webhook endpoints must use HTTPS.");
  const host = url.hostname.toLowerCase();
  if (host === "localhost" || host === "127.0.0.1" || host === "::1" || host.endsWith(".local")) {
    throw new Error("Webhook endpoint is not publicly routable.");
  }
  return url;
}

export async function enqueueApplicationEvent(input: {
  applicationId: string;
  transactionId?: string;
  eventType: string;
  payload: Prisma.InputJsonObject;
}) {
  const endpoints = await prisma.webhookEndpoint.findMany({
    where: { applicationId: input.applicationId, isActive: true }
  });
  if (!endpoints.length) return [];

  return prisma.$transaction(
    endpoints.map((endpoint) => prisma.webhookEvent.create({
      data: {
        endpointId: endpoint.id,
        transactionId: input.transactionId,
        eventType: input.eventType,
        payload: input.payload
      }
    }))
  );
}

export async function deliverWebhookEvent(eventId: string) {
  const event = await prisma.webhookEvent.findUnique({
    where: { id: eventId },
    include: { endpoint: true, deliveries: { orderBy: { attemptNumber: "desc" }, take: 1 } }
  });
  if (!event || !event.endpoint.isActive) return { delivered: false, terminal: true };
  if (event.status === "DELIVERED") return { delivered: true, terminal: true };

  const attemptNumber = (event.deliveries[0]?.attemptNumber ?? 0) + 1;
  if (attemptNumber > MAX_ATTEMPTS) {
    await prisma.webhookEvent.update({ where: { id: event.id }, data: { status: "FAILED" } });
    return { delivered: false, terminal: true };
  }

  const url = assertSafeWebhookUrl(event.endpoint.url);
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const body = JSON.stringify({ id: event.id, type: event.eventType, createdAt: event.createdAt.toISOString(), data: event.payload });
  const signature = signPayload(event.endpoint.signingSecret, timestamp, body);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);

  let httpStatus: number | null = null;
  let responseBody: string | null = null;
  let succeeded = false;
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "user-agent": "SawaPay-Webhooks/1.0",
        "x-sawapay-event-id": event.id,
        "x-sawapay-timestamp": timestamp,
        "x-sawapay-signature": `v1=${signature}`
      },
      body,
      signal: controller.signal,
      redirect: "error"
    });
    httpStatus = response.status;
    responseBody = (await response.text()).slice(0, 2000);
    succeeded = response.status >= 200 && response.status < 300;
  } catch (error) {
    responseBody = error instanceof Error ? error.message.slice(0, 500) : "Delivery failed";
  } finally {
    clearTimeout(timeout);
  }

  await prisma.$transaction(async (tx) => {
    await tx.webhookDelivery.create({ data: { eventId: event.id, endpointId: event.endpointId, attemptNumber, httpStatus, succeeded, responseBody } });
    await tx.webhookEvent.update({
      where: { id: event.id },
      data: { status: succeeded ? "DELIVERED" : attemptNumber >= MAX_ATTEMPTS ? "FAILED" : "RETRYING" }
    });
  });

  return { delivered: succeeded, terminal: succeeded || attemptNumber >= MAX_ATTEMPTS };
}

export async function deliverPendingWebhooks(limit = 50) {
  const events = await prisma.webhookEvent.findMany({
    where: { status: { in: ["PENDING", "RETRYING"] }, endpoint: { isActive: true } },
    orderBy: { createdAt: "asc" },
    take: Math.min(Math.max(limit, 1), 100)
  });
  const results = [];
  for (const event of events) results.push(await deliverWebhookEvent(event.id));
  return results;
}
