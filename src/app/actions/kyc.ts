"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { kycPersonalSchema, kybBusinessSchema } from "@/lib/validation";
import { writeAuditLog } from "@/lib/audit";
import { getVerificationProvider } from "@/lib/compliance/provider";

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

  const provider = getVerificationProvider("MANUAL");
  const providerResult = await provider.submitPersonal({
    fullName: user.fullName,
    dateOfBirth: new Date(parsed.data.dateOfBirth),
    nationality: parsed.data.nationality,
    idType: parsed.data.idType,
    idNumber: parsed.data.idNumber
  });

  await prisma.$transaction(async (tx) => {
    const submission = await tx.kycSubmission.create({
      data: {
        userId: user.id,
        status: providerResult.status,
        provider: providerResult.provider,
        providerReference: providerResult.providerReference,
        riskLevel: providerResult.riskLevel,
        dateOfBirth: new Date(parsed.data.dateOfBirth),
        nationality: parsed.data.nationality,
        idType: parsed.data.idType,
        idNumber: parsed.data.idNumber,
        addressLine: parsed.data.addressLine
      }
    });

    await tx.complianceCase.create({
      data: {
        userId: user.id,
        caseType: "KYC",
        title: "Personal identity verification",
        provider: providerResult.provider,
        providerReference: providerResult.providerReference,
        riskLevel: providerResult.riskLevel,
        metadata: { kycSubmissionId: submission.id }
      }
    });

    await tx.user.update({ where: { id: user.id }, data: { status: "PENDING_VERIFICATION" } });
    await writeAuditLog(
      { actorType: "user", actorId: user.id, action: "kyc.submitted", targetType: "KycSubmission", targetId: submission.id },
      tx
    );
  });

  revalidatePath("/dashboard/kyc");
  return { success: "Identity verification submitted for review." };
}

export async function submitBusinessKybAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = kybBusinessSchema.safeParse({
    legalBusinessName: formData.get("legalBusinessName"),
    tradingName: formData.get("tradingName") || undefined,
    registrationNumber: formData.get("registrationNumber"),
    registrationCountry: formData.get("registrationCountry"),
    businessAddress: formData.get("businessAddress"),
    businessType: formData.get("businessType"),
    industry: formData.get("industry"),
    website: formData.get("website") || undefined,
    representativeName: formData.get("representativeName"),
    representativeRole: formData.get("representativeRole"),
    ownershipPercentage: formData.get("ownershipPercentage") || undefined
  });
  if (!parsed.success) return { error: parsed.error.errors[0]?.message ?? "Invalid input" };

  const business = await prisma.businessAccount.findUnique({ where: { userId: user.id } });
  if (!business) return { error: "No business account found." };

  const existing = await prisma.kybSubmission.findFirst({
    where: { businessAccountId: business.id, status: { in: ["PENDING", "UNDER_REVIEW"] } }
  });
  if (existing) return { error: "Your business already has a verification submission under review." };

  const provider = getVerificationProvider("MANUAL");
  const providerResult = await provider.submitBusiness({
    legalBusinessName: parsed.data.legalBusinessName,
    registrationNumber: parsed.data.registrationNumber,
    registrationCountry: parsed.data.registrationCountry
  });

  await prisma.$transaction(async (tx) => {
    const submission = await tx.kybSubmission.create({
      data: {
        businessAccountId: business.id,
        status: providerResult.status,
        provider: providerResult.provider,
        providerReference: providerResult.providerReference,
        riskLevel: providerResult.riskLevel,
        legalBusinessName: parsed.data.legalBusinessName,
        registrationNumber: parsed.data.registrationNumber,
        registrationCountry: parsed.data.registrationCountry,
        businessAddress: parsed.data.businessAddress
      }
    });

    await tx.businessAccount.update({
      where: { id: business.id },
      data: {
        legalBusinessName: parsed.data.legalBusinessName,
        tradingName: parsed.data.tradingName,
        registrationNumber: parsed.data.registrationNumber,
        registrationCountry: parsed.data.registrationCountry,
        businessAddress: parsed.data.businessAddress,
        businessType: parsed.data.businessType,
        industry: parsed.data.industry,
        website: parsed.data.website || null,
        kybStatus: providerResult.status
      }
    });

    await tx.businessRepresentative.create({
      data: {
        businessAccountId: business.id,
        fullName: parsed.data.representativeName,
        role: parsed.data.representativeRole,
        ownershipPercentage:
          typeof parsed.data.ownershipPercentage === "number" && !Number.isNaN(parsed.data.ownershipPercentage)
            ? parsed.data.ownershipPercentage
            : undefined
      }
    });

    await tx.complianceCase.create({
      data: {
        userId: user.id,
        businessAccountId: business.id,
        caseType: "KYB",
        title: "Business verification",
        provider: providerResult.provider,
        providerReference: providerResult.providerReference,
        riskLevel: providerResult.riskLevel,
        metadata: { kybSubmissionId: submission.id }
      }
    });

    await writeAuditLog(
      { actorType: "user", actorId: user.id, action: "kyb.submitted", targetType: "KybSubmission", targetId: submission.id },
      tx
    );
  });

  revalidatePath("/business/dashboard/kyb");
  revalidatePath("/business/dashboard");
  return { success: "Business verification submitted for review." };
}
