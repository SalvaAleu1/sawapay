"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { verifyPassword } from "@/lib/password";
import { createAdminSession, destroyAdminSession, requireAdmin } from "@/lib/session";
import { loginSchema, kycReviewSchema, exchangeRateUpdateSchema } from "@/lib/validation";
import { writeAuditLog } from "@/lib/audit";

export interface FormState {
  error?: string;
  success?: string;
}

export async function adminLoginAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = loginSchema.safeParse({ email: formData.get("email"), password: formData.get("password") });
  if (!parsed.success) return { error: "Enter a valid email and password." };

  const admin = await prisma.adminUser.findUnique({ where: { email: parsed.data.email } });
  if (!admin || !admin.isActive) return { error: "Incorrect email or password." };

  const ok = await verifyPassword(parsed.data.password, admin.passwordHash);
  if (!ok) return { error: "Incorrect email or password." };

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

  const submission = await prisma.kycSubmission.findUnique({ where: { id: parsed.data.kycSubmissionId } });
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

    if (parsed.data.decision === "APPROVED") {
      await tx.user.update({ where: { id: submission.userId }, data: { status: "ACTIVE" } });
    } else if (parsed.data.decision === "REJECTED") {
      await tx.user.update({ where: { id: submission.userId }, data: { status: "RESTRICTED" } });
    }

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
  return { success: `KYC submission ${parsed.data.decision.toLowerCase().replace("_", " ")}.` };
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
  if (parsed.data.baseCurrencyCode === parsed.data.quoteCurrencyCode) {
    return { error: "Base and quote currency must differ." };
  }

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
      {
        actorType: "admin",
        adminUserId: admin.id,
        action: "exchange_rate.updated",
        metadata: parsed.data
      },
      tx
    );
  });

  revalidatePath("/admin/exchange-rates");
  return { success: "Exchange rate updated." };
}
