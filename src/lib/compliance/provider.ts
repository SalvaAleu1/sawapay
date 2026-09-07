import "server-only";
import crypto from "node:crypto";
import type { RiskLevel, VerificationProvider } from "@prisma/client";

export interface VerificationResult {
  provider: VerificationProvider;
  providerReference: string;
  status: "PENDING" | "UNDER_REVIEW";
  riskLevel: RiskLevel;
}

export interface PersonalVerificationInput {
  fullName: string;
  dateOfBirth: Date;
  nationality: string;
  idType: string;
  idNumber: string;
}

export interface BusinessVerificationInput {
  legalBusinessName: string;
  registrationNumber: string;
  registrationCountry: string;
}

export interface IdentityVerificationProvider {
  key: VerificationProvider;
  submitPersonal(input: PersonalVerificationInput): Promise<VerificationResult>;
  submitBusiness(input: BusinessVerificationInput): Promise<VerificationResult>;
}

const manualProvider: IdentityVerificationProvider = {
  key: "MANUAL",
  async submitPersonal() {
    return {
      provider: "MANUAL",
      providerReference: `manual_kyc_${crypto.randomUUID()}`,
      status: "PENDING",
      riskLevel: "UNKNOWN"
    };
  },
  async submitBusiness() {
    return {
      provider: "MANUAL",
      providerReference: `manual_kyb_${crypto.randomUUID()}`,
      status: "PENDING",
      riskLevel: "UNKNOWN"
    };
  }
};

export function getVerificationProvider(provider: VerificationProvider = "MANUAL"): IdentityVerificationProvider {
  if (provider === "MANUAL") return manualProvider;
  throw new Error(`Verification provider ${provider} is not configured.`);
}
