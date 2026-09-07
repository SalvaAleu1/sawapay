"use server";

import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { verifyPin } from "@/lib/password";
import { payMerchant, LedgerError } from "@/lib/ledger";
import { enqueueApplicationEvent } from "@/lib/webhooks/delivery";

export interface CheckoutState { error?: string; }

export async function payCheckoutSessionAction(_prev: CheckoutState, formData: FormData): Promise<CheckoutState> {
  const user = await requireUser();
  const sessionId = String(formData.get("sessionId") || "");
  const pin = String(formData.get("pin") || "");
  if (!/^[0-9]{4}$/.test(pin)) return { error: "Enter your 4-digit transaction PIN." };

  const session = await prisma.checkoutSession.findUnique({
    where: { id: sessionId },
    include: { businessAccount: true }
  });
  if (!session || session.status !== "CREATED" || session.expiresAt <= new Date()) return { error: "This checkout session is no longer available." };
  if (!session.businessAccount.merchantCode || session.businessAccount.kybStatus !== "APPROVED") return { error: "This merchant cannot currently accept payments." };
  if (session.businessAccount.userId === user.id) return { error: "You cannot pay your own business checkout." };

  const payer = await prisma.user.findUnique({ where: { id: user.id }, select: { transactionPinHash: true, pinLockedUntil: true } });
  if (!payer?.transactionPinHash) return { error: "Set a transaction PIN before paying." };
  if (payer.pinLockedUntil && payer.pinLockedUntil > new Date()) return { error: "Your transaction PIN is temporarily locked." };
  if (!(await verifyPin(pin, payer.transactionPinHash))) return { error: "Incorrect transaction PIN." };

  try {
    const result = await payMerchant({
      payerUserId: user.id,
      merchantCode: session.businessAccount.merchantCode,
      currencyCode: session.currencyCode,
      amount: session.amount,
      description: `Hosted checkout ${session.id}`,
      idempotencyKey: `checkout:${session.id}`
    });

    const claimed = await prisma.checkoutSession.updateMany({
      where: { id: session.id, status: "CREATED", transactionId: null },
      data: { status: "COMPLETED", transactionId: result.transactionId }
    });
    if (claimed.count !== 1) return { error: "This checkout session was already completed." };

    if (session.applicationId) {
      await enqueueApplicationEvent({
        applicationId: session.applicationId,
        transactionId: result.transactionId,
        eventType: "checkout.completed",
        payload: {
          checkoutSessionId: session.id,
          transactionId: result.transactionId,
          reference: result.reference,
          amount: session.amount.toString(),
          currency: session.currencyCode,
          status: result.status
        }
      });
    }
    if (session.successUrl) redirect(session.successUrl);
    redirect(`/checkout/${session.id}?paid=1`);
  } catch (error) {
    if (error instanceof LedgerError) return { error: error.message };
    throw error;
  }
}
