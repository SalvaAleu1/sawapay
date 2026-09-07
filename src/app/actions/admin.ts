"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { verifyPassword } from "@/lib/password";
import { createAdminSession, destroyAdminSession, requireAdmin } from "@/lib/session";
import {
  loginSchema,
  kycReviewSchema,
  kybReviewSchema,
  exchangeRateUpdateSchema,
  adminPinResetSchema
} from "@/lib/validation";
import { writeAuditLog } from "@/lib/audit";
import { generatePersonalAccountNumber, generateMerchantCode } from "@/lib/accountNumber";
import { refreshUserActivation } from "@/lib/onboarding/activation";

export interface FormState {
  error?: string;
  success?: string;
}

export async function adminLoginAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = loginSchema.safeParse({ email: formData.get("email"), password: formData.get("password") });
  if (!parsed.success) return { error: "Enter a valid email and password." };

  const admin = await prisma.adminUser.findUnique({ where: { email: parsed.data.email } });
  if (!admin || !admin.isActive) return { error: "Incorrect email or password." };
  if (!(await verifyPassword(parsed.data.password, admin.passwordHash))) return { error: "Incorrect email or password." };

  await createAdminSession(admin.id);
  await writeAuditLog({ actorType: "admin", adminUserId: admin.id, action: "admin.login" });
  redirect("/admin");
}

export async function adminLogoutAction() {
  await destroyAdminSession();
  redirect("/admin/login");
}

export async function reviewKycAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireAdmin(["SUPER_ADMIN", "COMPLIANCE_ADMIN"]);
  const parsed = kycReviewSchema.safeParse({
    kycSubmissionId: formData.get("kycSubmissionId"),
    decision: formData.get("decision"),
    notes: formData.get("notes") || undefined
  });
  if (!parsed.success) return { error: parsed.error.errors[0]?.message ?? "Invalid input" };

  const submission = await prisma.kycSubmission.findUnique({
    where: { id: parsed.data.kycSubmissionId },
    include: { user: { include: { personalAccount: true } } }
  });
  if (!submission) return { error: "Submission not found." };

  await prisma.$transaction(async (tx) => {
    await tx.kycSubmission.update({
      where: { id: submission.id },
      data: {
        status: parsed.data.decision,
        reviewNotes: parsed.data.notes,
        reviewedByAdminId: admin.id,
        reviewedAt: new Date()
      }
    });

    if (parsed.data.decision === "APPROVED" && submission.user.accountType === "PERSONAL") {
      if (!submission.user.personalAccount) {
        const accountNumber = await generatePersonalAccountNumber(tx);
        await tx.personalAccount.create({ data: { userId: submission.userId, accountNumber } });
      }
      await refreshUserActivation(tx, submission.userId);
    } else if (parsed.data.decision === "REJECTED") {
      await tx.user.update({ where: { id: submission.userId }, data: { status: "RESTRICTED" } });
    }

    await tx.complianceCase.updateMany({
      where: { providerReference: submission.providerReference, caseType: "KYC", status: { notIn: ["RESOLVED", "CLOSED"] } },
      data: {
        status:
          parsed.data.decision === "APPROVED"
            ? "RESOLVED"
            : parsed.data.decision === "REQUIRES_MORE_INFO"
              ? "ACTION_REQUIRED"
              : "CLOSED",
        assignedAdminId: admin.id,
        reason: parsed.data.notes,
        resolvedAt: parsed.data.decision === "APPROVED" || parsed.data.decision === "REJECTED" ? new Date() : null
      }
    });

    await writeAuditLog(
      {
        actorType: "admin",
        adminUserId: admin.id,
        action: "kyc.reviewed",
        targetType: "KycSubmission",
        targetId: submission.id,
        metadata: { decision: parsed.data.decision }
      },
      tx
    );
  });

  revalidatePath("/admin/kyc");
  revalidatePath("/dashboard");
  return { success: `KYC submission ${parsed.data.decision.toLowerCase().replaceAll("_", " ")}.` };
}

export async function reviewKybAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireAdmin(["SUPER_ADMIN", "COMPLIANCE_ADMIN"]);
  const parsed = kybReviewSchema.safeParse({
    kybSubmissionId: formData.get("kybSubmissionId"),
    decision: formData.get("decision"),
    notes: formData.get("notes") || undefined
  });
  if (!parsed.success) return { error: parsed.error.errors[0]?.message ?? "Invalid input" };

  const submission = await prisma.kybSubmission.findUnique({
    where: { id: parsed.data.kybSubmissionId },
    include: { businessAccount: true }
  });
  if (!submission) return { error: "Business submission not found." };

  await prisma.$transaction(async (tx) => {
    await tx.kybSubmission.update({
      where: { id: submission.id },
      data: {
        status: parsed.data.decision,
        reviewNotes: parsed.data.notes,
        reviewedByAdminId: admin.id,
        reviewedAt: new Date()
      }
    });

    if (parsed.data.decision === "APPROVED") {
      const merchantCode = submission.businessAccount.merchantCode ?? await generateMerchantCode(tx);
      await tx.businessAccount.update({
        where: { id: submission.businessAccountId },
        data: { kybStatus: "APPROVED", merchantCode }
      });
      await refreshUserActivation(tx, submission.businessAccount.userId);
    } else if (parsed.data.decision === "REJECTED") {
      await tx.businessAccount.update({
        where: { id: submission.businessAccountId },
        data: { kybStatus: "REJECTED" }
      });
      await tx.user.update({
        where: { id: submission.businessAccount.userId },
        data: { status: "RESTRICTED" }
      });
    } else {
      await tx.businessAccount.update({
        where: { id: submission.businessAccountId },
        data: { kybStatus: "REQUIRES_MORE_INFO" }
      });
    }

    await tx.complianceCase.updateMany({
      where: { providerReference: submission.providerReference, caseType: "KYB", status: { notIn: ["RESOLVED", "CLOSED"] } },
      data: {
        status:
          parsed.data.decision === "APPROVED"
            ? "RESOLVED"
            : parsed.data.decision === "REQUIRES_MORE_INFO"
              ? "ACTION_REQUIRED"
              : "CLOSED",
        assignedAdminId: admin.id,
        reason: parsed.data.notes,
        resolvedAt: parsed.data.decision === "APPROVED" || parsed.data.decision === "REJECTED" ? new Date() : null
      }
    });

    await writeAuditLog(
      {
        actorType: "admin",
        adminUserId: admin.id,
        action: "kyb.reviewed",
        targetType: "KybSubmission",
        targetId: submission.id,
        metadata: { decision: parsed.data.decision }
      },
      tx
    );
  });

  revalidatePath("/admin/kyb");
  revalidatePath("/business/dashboard");
  return { success: `KYB submission ${parsed.data.decision.toLowerCase().replaceAll("_", " ")}.` };
}

export async function resetUserPinAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireAdmin(["SUPER_ADMIN", "SUPPORT_ADMIN", "COMPLIANCE_ADMIN"]);
  const parsed = adminPinResetSchema.safeParse({ userId: formData.get("userId") });
  if (!parsed.success) return { error: "Invalid user." };

  const user = await prisma.user.findUnique({ where: { id: parsed.data.userId } });
  if (!user) return { error: "User not found." };

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: user.id },
      data: { transactionPinHash: null, pinFailedAttempts: 0, pinLockedUntil: null }
    });
    await tx.session.deleteMany({ where: { userId: user.id } });
    await writeAuditLog(
      {
        actorType: "admin",
        adminUserId: admin.id,
        action: "pin.reset_by_support",
        targetType: "User",
        targetId: user.id
      },
      tx
    );
  });

  revalidatePath("/admin/users");
  return { success: "Transaction PIN cleared. The user must set a new PIN after signing in again." };
}

export async function updateExchangeRateAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireAdmin(["SUPER_ADMIN"]);
  const parsed = exchangeRateUpdateSchema.safeParse({
    baseCurrencyCode: formData.get("baseCurrencyCode"),
    quoteCurrencyCode: formData.get("quoteCurrencyCode"),
    buyRate: formData.get("buyRate"),
    sellRate: formData.get("sellRate")
  });
  if (!parsed.success) return { error: parsed.error.errors[0]?.message ?? "Invalid input" };
  if (parsed.data.baseCurrencyCode === parsed.data.quoteCurrencyCode) return { error: "Base and quote currency must differ." };

  await prisma.$transaction(async (tx) => {
    await tx.exchangeRate.updateMany({
      where: {
        baseCurrencyCode: parsed.data.baseCurrencyCode,
        quoteCurrencyCode: parsed.data.quoteCurrencyCode,
        isActive: true
      },
      data: { isActive: false }
    });

    await tx.exchangeRate.create({
      data: {
        baseCurrencyCode: parsed.data.baseCurrencyCode,
        quoteCurrencyCode: parsed.data.quoteCurrencyCode,
        buyRate: parsed.data.buyRate,
        sellRate: parsed.data.sellRate,
        setByAdminId: admin.id,
        isActive: true
      }
    });

    await writeAuditLog(
      { actorType: "admin", adminUserId: admin.id, action: "exchange_rate.updated", metadata: parsed.data },
      tx
    );
  });

  revalidatePath("/admin/exchange-rates");
  return { success: "Exchange rate updated." };
}
