"use server";

import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { LedgerError, payMerchant } from "@/lib/ledger";
import {
  paymentLinkSchema,
  paymentAttemptSchema,
  merchantQrPaymentSchema,
  refundFormSchema,
  linkedBusinessSchema
} from "@/lib/validation";
import { writeAuditLog } from "@/lib/audit";
import { assertUserTransactionPin } from "@/lib/transactionPin";
import { payPaymentLink } from "@/lib/paymentLinks";
import { refundMerchantPayment } from "@/lib/refunds";
import { createNotification } from "@/lib/notifications";
import { verifyPassword } from "@/lib/password";
import { normalizeInternationalPhone } from "@/lib/countries";
import { redirect } from "next/navigation";

export interface FormState { error?: string; success?: string; }

export async function createLinkedBusinessAction(
  _prev: FormState,
  formData: FormData
): Promise<FormState> {
  const user = await requireUser();
  const parsed = linkedBusinessSchema.safeParse({
    currentPassword: formData.get("currentPassword"),
    legalBusinessName: formData.get("legalBusinessName"),
    tradingName: formData.get("tradingName") || undefined,
    businessType: formData.get("businessType"),
    industry: formData.get("industry"),
    businessEmail: formData.get("businessEmail"),
    businessPhoneCountryCode: formData.get("businessPhoneCountryCode"),
    businessPhoneNumber: formData.get("businessPhoneNumber"),
    registrationCountry: formData.get("registrationCountry"),
    registrationNumber: formData.get("registrationNumber") || undefined,
    businessAddress: formData.get("businessAddress"),
    businessCity: formData.get("businessCity"),
    businessStateRegion: formData.get("businessStateRegion") || undefined,
    businessPostalCode: formData.get("businessPostalCode") || undefined,
    website: formData.get("website") || undefined,
    representativeRole: formData.get("representativeRole"),
    ownershipPercentage: formData.get("ownershipPercentage") || undefined,
    confirmation: formData.get("confirmation")
  });
  if (!parsed.success) return { error: parsed.error.errors[0]?.message ?? "Check your business details." };

  const fullUser = await prisma.user.findUnique({
    where: { id: user.id },
    include: { personalAccount: true, businessAccount: true }
  });
  if (!fullUser || fullUser.accountType !== "PERSONAL") return { error: "Use a personal SawaPay account to link a business." };
  if (fullUser.businessAccount) return { error: "A business account is already linked to this profile." };
  if (fullUser.status !== "ACTIVE" || !fullUser.emailVerifiedAt || !fullUser.personalAccount) {
    return { error: "Complete personal account verification before linking a business." };
  }
  if (!(await verifyPassword(parsed.data.currentPassword, fullUser.passwordHash))) {
    return { error: "Your password could not be confirmed." };
  }

  const businessPhone = normalizeInternationalPhone(parsed.data.businessPhoneCountryCode, parsed.data.businessPhoneNumber);
  const created = await prisma.$transaction(async (tx) => {
    const account = await tx.businessAccount.create({
      data: {
        userId: fullUser.id,
        accessMode: "LINKED_TO_PERSONAL",
        legalBusinessName: parsed.data.legalBusinessName,
        tradingName: parsed.data.tradingName,
        registrationNumber: parsed.data.registrationNumber,
        registrationCountry: parsed.data.registrationCountry,
        businessAddress: parsed.data.businessAddress,
        businessCity: parsed.data.businessCity,
        businessStateRegion: parsed.data.businessStateRegion,
        businessPostalCode: parsed.data.businessPostalCode,
        businessEmail: parsed.data.businessEmail.toLowerCase(),
        businessPhone,
        businessPhoneCountryCode: parsed.data.businessPhoneCountryCode,
        businessType: parsed.data.businessType,
        industry: parsed.data.industry,
        website: parsed.data.website || null,
        kybStatus: "NOT_STARTED"
      }
    });
    await tx.businessRepresentative.create({
      data: {
        businessAccountId: account.id,
        fullName: fullUser.fullName,
        role: parsed.data.representativeRole,
        email: fullUser.email,
        phone: fullUser.phone,
        ownershipPercentage: typeof parsed.data.ownershipPercentage === "number" && !Number.isNaN(parsed.data.ownershipPercentage)
          ? parsed.data.ownershipPercentage
          : undefined
      }
    });
    await writeAuditLog({
      actorType: "user",
      actorId: fullUser.id,
      action: "business.linked_to_personal",
      targetType: "BusinessAccount",
      targetId: account.id
    }, tx);
    return account;
  });

  revalidatePath("/dashboard");
  revalidatePath("/business/dashboard");
  redirect("/business/dashboard/kyb");
}

export async function createPaymentLinkAction(
  _prev: FormState,
  formData: FormData
): Promise<FormState> {
  const user = await requireUser();
  const business = await prisma.businessAccount.findUnique({ where: { userId: user.id } });
  if (!business) return { error: "No business account found." };
  if (user.status !== "ACTIVE" || business.kybStatus !== "APPROVED" || !business.merchantCode) {
    return { error: "Complete email and business verification before accepting payments." };
  }
  const parsed = paymentLinkSchema.safeParse({
    title: formData.get("title"),
    amount: formData.get("amount"),
    currencyCode: formData.get("currencyCode"),
    description: formData.get("description") || undefined,
    expiresAt: formData.get("expiresAt") || undefined
  });
  if (!parsed.success) return { error: parsed.error.errors[0]?.message ?? "Invalid input" };
  const expiresAt = parsed.data.expiresAt ? new Date(parsed.data.expiresAt) : null;
  if (expiresAt && expiresAt <= new Date()) return { error: "Expiry must be in the future." };

  const slug = crypto.randomBytes(9).toString("base64url");
  const link = await prisma.paymentLink.create({
    data: {
      businessAccountId: business.id,
      slug,
      title: parsed.data.title,
      amount: parsed.data.amount,
      currencyCode: parsed.data.currencyCode,
      description: parsed.data.description,
      expiresAt
    }
  });
  await writeAuditLog({
    actorType: "user",
    actorId: user.id,
    action: "payment_link.created",
    targetType: "PaymentLink",
    targetId: link.id
  });
  revalidatePath("/business/dashboard/payment-links");
  return { success: "Payment link created." };
}

export async function deactivatePaymentLinkAction(formData: FormData) {
  const user = await requireUser();
  const id = String(formData.get("paymentLinkId") || "");
  const business = await prisma.businessAccount.findUnique({ where: { userId: user.id } });
  if (!business || !id) return;
  const updated = await prisma.paymentLink.updateMany({
    where: { id, businessAccountId: business.id, isActive: true },
    data: { isActive: false }
  });
  if (updated.count) {
    await writeAuditLog({
      actorType: "user",
      actorId: user.id,
      action: "payment_link.deactivated",
      targetType: "PaymentLink",
      targetId: id
    });
  }
  revalidatePath("/business/dashboard/payment-links");
}

export async function payPaymentLinkAction(
  _prev: FormState,
  formData: FormData
): Promise<FormState> {
  const user = await requireUser();
  const slug = String(formData.get("slug") || "");
  const parsed = paymentAttemptSchema.safeParse({
    attemptId: formData.get("attemptId"),
    pin: formData.get("pin")
  });
  if (!slug || !parsed.success) {
    return {
      error: parsed.success
        ? "Payment link is invalid."
        : parsed.error.errors[0]?.message ?? "Invalid payment."
    };
  }
  try {
    await assertUserTransactionPin(user.id, parsed.data.pin);
    const result = await payPaymentLink({
      slug,
      payerUserId: user.id,
      attemptId: parsed.data.attemptId
    });
    revalidatePath("/dashboard");
    return { success: "Payment completed. Reference " + result.reference + "." };
  } catch (error) {
    if (error instanceof Error) return { error: error.message };
    return { error: "Payment could not be completed." };
  }
}

export async function payMerchantQrAction(
  _prev: FormState,
  formData: FormData
): Promise<FormState> {
  const user = await requireUser();
  const parsed = merchantQrPaymentSchema.safeParse({
    merchantCode: formData.get("merchantCode"),
    amount: formData.get("amount"),
    currencyCode: formData.get("currencyCode"),
    attemptId: formData.get("attemptId"),
    pin: formData.get("pin")
  });
  if (!parsed.success) return { error: parsed.error.errors[0]?.message ?? "Invalid merchant payment." };
  try {
    await assertUserTransactionPin(user.id, parsed.data.pin);
    const result = await payMerchant({
      payerUserId: user.id,
      merchantCode: parsed.data.merchantCode,
      currencyCode: parsed.data.currencyCode,
      amount: parsed.data.amount,
      description: "Merchant QR payment",
      idempotencyKey: "merchant-qr:" + parsed.data.merchantCode + ":" + parsed.data.attemptId
    });
    const merchant = await prisma.businessAccount.findUnique({
      where: { merchantCode: parsed.data.merchantCode }
    });
    if (merchant) {
      await Promise.all([
        createNotification({
          userId: user.id,
          category: "transaction",
          title: "QR payment completed",
          body: "Your merchant payment completed. Reference " + result.reference + ".",
          email: true
        }),
        createNotification({
          userId: merchant.userId,
          category: "transaction",
          title: "QR payment received",
          body: "A QR payment was received. Reference " + result.reference + ".",
          email: true
        })
      ]).catch((error) => console.error("QR notification enqueue failed", error));
    }
    revalidatePath("/dashboard");
    return { success: "Payment completed. Reference " + result.reference + "." };
  } catch (error) {
    if (error instanceof Error) return { error: error.message };
    return { error: "Merchant payment could not be completed." };
  }
}

export async function refundMerchantPaymentAction(
  _prev: FormState,
  formData: FormData
): Promise<FormState> {
  const user = await requireUser();
  const parsed = refundFormSchema.safeParse({
    originalTransactionId: formData.get("originalTransactionId"),
    amount: formData.get("amount"),
    reason: formData.get("reason") || undefined,
    attemptId: formData.get("attemptId"),
    pin: formData.get("pin")
  });
  if (!parsed.success) return { error: parsed.error.errors[0]?.message ?? "Invalid refund." };
  try {
    await assertUserTransactionPin(user.id, parsed.data.pin);
    const result = await refundMerchantPayment({
      businessOwnerUserId: user.id,
      originalTransactionId: parsed.data.originalTransactionId,
      amount: parsed.data.amount,
      reason: parsed.data.reason,
      idempotencyKey: "dashboard-refund:" + user.id + ":" + parsed.data.attemptId
    });
    revalidatePath("/business/dashboard/transactions");
    revalidatePath("/dashboard");
    const statusText = result.status === "COMPLETED"
      ? "Refund completed."
      : "Refund submitted and awaiting card-provider confirmation.";
    return {
      success:
        statusText + " Reference " + result.reference +
        ". Remaining refundable: " + result.remainingRefundable + " " + result.currencyCode + "."
    };
  } catch (error) {
    if (error instanceof Error) return { error: error.message };
    return { error: "Refund could not be completed." };
  }
}
