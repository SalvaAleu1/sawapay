"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { kycPersonalSchema, kybBusinessSchema } from "@/lib/validation";
import { writeAuditLog } from "@/lib/audit";

export interface FormState {
  error?: string;
  success?: string;
}

export async function submitPersonalKycAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = kycPersonalSchema.safeParse({
    dateOfBirth: formData.get("dateOfBirth"),
    nationality: formData.get("nationality"),
    idType: formData.get("idType"),
    idNumber: formData.get("idNumber"),
    addressLine: formData.get("addressLine")
  });
  if (!parsed.success) return { error: parsed.error.errors[0]?.message ?? "Invalid input" };

  const existing = await prisma.kycSubmission.findFirst({
    where: { userId: user.id, status: { in: ["PENDING", "UNDER_REVIEW"] } }
  });
  if (existing) return { error: "You already have a KYC submission under review." };

  await prisma.kycSubmission.create({
    data: {
      userId: user.id,
      status: "PENDING",
      dateOfBirth: new Date(parsed.data.dateOfBirth),
      nationality: parsed.data.nationality,
      idType: parsed.data.idType,
      idNumber: parsed.data.idNumber,
      addressLine: parsed.data.addressLine
    }
  });

  await prisma.user.update({ where: { id: user.id }, data: { status: "PENDING_VERIFICATION" } });
  await writeAuditLog({ actorType: "user", actorId: user.id, action: "kyc.submitted" });

  revalidatePath("/dashboard/kyc");
  return {
    success:
      "KYC submitted. An administrator will review your details, including any identity documents you send to support, before approval."
  };
}

export async function submitBusinessKybAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = kybBusinessSchema.safeParse({
    legalBusinessName: formData.get("legalBusinessName"),
    tradingName: formData.get("tradingName") || undefined,
    registrationNumber: formData.get("registrationNumber"),
    businessAddress: formData.get("businessAddress")
  });
  if (!parsed.success) return { error: parsed.error.errors[0]?.message ?? "Invalid input" };

  const business = await prisma.businessAccount.findUnique({ where: { userId: user.id } });
  if (!business) return { error: "No business account found." };

  await prisma.businessAccount.update({
    where: { userId: user.id },
    data: {
      legalBusinessName: parsed.data.legalBusinessName,
      tradingName: parsed.data.tradingName,
      registrationNumber: parsed.data.registrationNumber,
      businessAddress: parsed.data.businessAddress,
      kybStatus: "PENDING"
    }
  });

  await writeAuditLog({ actorType: "user", actorId: user.id, action: "kyb.submitted" });
  revalidatePath("/business/dashboard/kyb");
  return { success: "Business verification submitted for review." };
}
