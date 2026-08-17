"use server";

import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { paymentLinkSchema } from "@/lib/validation";
import { writeAuditLog } from "@/lib/audit";

export interface FormState {
  error?: string;
  success?: string;
}

export async function createPaymentLinkAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const business = await prisma.businessAccount.findUnique({ where: { userId: user.id } });
  if (!business) return { error: "No business account found." };

  const parsed = paymentLinkSchema.safeParse({
    title: formData.get("title"),
    amount: formData.get("amount"),
    currencyCode: formData.get("currencyCode"),
    description: formData.get("description") || undefined
  });
  if (!parsed.success) return { error: parsed.error.errors[0]?.message ?? "Invalid input" };

  const slug = crypto.randomBytes(6).toString("base64url");

  await prisma.paymentLink.create({
    data: {
      businessAccountId: business.id,
      slug,
      title: parsed.data.title,
      amount: parsed.data.amount,
      currencyCode: parsed.data.currencyCode,
      description: parsed.data.description
    }
  });

  await writeAuditLog({ actorType: "user", actorId: user.id, action: "payment_link.created" });
  revalidatePath("/business/dashboard/payment-links");
  return { success: "Payment link created." };
}
