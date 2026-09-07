"use server";

import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { verifyPin } from "@/lib/password";
import { payMerchant, LedgerError } from "@/lib/ledger";
import { paymentLinkSchema } from "@/lib/validation";
import { writeAuditLog } from "@/lib/audit";

export interface FormState { error?: string; success?: string; }

export async function createPaymentLinkAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const business = await prisma.businessAccount.findUnique({ where: { userId: user.id } });
  if (!business) return { error: "No business account found." };
  if (user.status !== "ACTIVE" || business.kybStatus !== "APPROVED" || !business.merchantCode) {
    return { error: "Complete email and business verification before accepting payments." };
  }
  const parsed = paymentLinkSchema.safeParse({ title: formData.get("title"), amount: formData.get("amount"), currencyCode: formData.get("currencyCode"), description: formData.get("description") || undefined });
  if (!parsed.success) return { error: parsed.error.errors[0]?.message ?? "Invalid input" };
  const slug = crypto.randomBytes(6).toString("base64url");
  await prisma.paymentLink.create({ data: { businessAccountId: business.id, slug, title: parsed.data.title, amount: parsed.data.amount, currencyCode: parsed.data.currencyCode, description: parsed.data.description } });
  await writeAuditLog({ actorType: "user", actorId: user.id, action: "payment_link.created" });
  revalidatePath("/business/dashboard/payment-links");
  return { success: "Payment link created." };
}

export async function payPaymentLinkAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const slug = String(formData.get("slug") || "");
  const pin = String(formData.get("pin") || "");
  if (!/^[0-9]{4}$/.test(pin)) return { error: "Enter your 4-digit transaction PIN." };
  const link = await prisma.paymentLink.findUnique({ where: { slug }, include: { businessAccount: true } });
  if (!link || !link.isActive || (link.expiresAt && link.expiresAt <= new Date())) return { error: "Payment link is not available." };
  if (link.businessAccount.userId === user.id) return { error: "You cannot pay your own payment link." };
  if (!link.businessAccount.merchantCode || link.businessAccount.kybStatus !== "APPROVED") {
    return { error: "This merchant is not currently verified to accept payments." };
  }
  const payer = await prisma.user.findUnique({ where: { id: user.id }, select: { transactionPinHash: true, pinLockedUntil: true } });
  if (!payer?.transactionPinHash) return { error: "Set a transaction PIN in Settings before paying." };
  if (payer.pinLockedUntil && payer.pinLockedUntil > new Date()) return { error: "Your transaction PIN is temporarily locked." };
  if (!(await verifyPin(pin, payer.transactionPinHash))) return { error: "Incorrect transaction PIN." };
  try {
    const result = await payMerchant({ payerUserId: user.id, merchantCode: link.businessAccount.merchantCode, currencyCode: link.currencyCode, amount: link.amount, description: link.title });
    await writeAuditLog({ actorType: "user", actorId: user.id, action: "payment_link.paid", targetType: "Transaction", targetId: result.transactionId, metadata: { slug, reference: result.reference } });
    revalidatePath("/dashboard");
    return { success: `Payment completed. Reference ${result.reference}.` };
  } catch (error) {
    if (error instanceof LedgerError) return { error: error.message };
    console.error(error);
    return { error: "Payment could not be completed. Please try again." };
  }
}
