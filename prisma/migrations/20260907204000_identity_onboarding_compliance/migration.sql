-- Phases 4-6: authentication security, onboarding and compliance foundation.

CREATE TYPE "VerificationProvider" AS ENUM ('MANUAL', 'SMILE_ID', 'SUMSUB');
CREATE TYPE "RiskLevel" AS ENUM ('UNKNOWN', 'LOW', 'MEDIUM', 'HIGH', 'CRITICAL');
CREATE TYPE "AuthTokenPurpose" AS ENUM ('EMAIL_VERIFICATION', 'PASSWORD_RESET');
CREATE TYPE "BusinessRepresentativeRole" AS ENUM ('DIRECTOR', 'BENEFICIAL_OWNER', 'AUTHORIZED_SIGNATORY');
CREATE TYPE "ComplianceCaseType" AS ENUM ('KYC', 'KYB', 'AML', 'SANCTIONS', 'PEP', 'FRAUD', 'ACCOUNT_REVIEW');
CREATE TYPE "ComplianceCaseStatus" AS ENUM ('OPEN', 'UNDER_REVIEW', 'ACTION_REQUIRED', 'RESOLVED', 'CLOSED');

ALTER TABLE "User"
  ADD COLUMN "failedLoginAttempts" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "loginLockedUntil" TIMESTAMP(3),
  ADD COLUMN "lastLoginAt" TIMESTAMP(3),
  ADD COLUMN "passwordChangedAt" TIMESTAMP(3),
  ADD COLUMN "onboardingCompletedAt" TIMESTAMP(3),
  ADD COLUMN "countryCode" TEXT;

CREATE INDEX "User_countryCode_idx" ON "User"("countryCode");

ALTER TABLE "BusinessAccount"
  ALTER COLUMN "merchantCode" DROP NOT NULL,
  ADD COLUMN "registrationCountry" TEXT,
  ADD COLUMN "businessType" TEXT,
  ADD COLUMN "industry" TEXT,
  ADD COLUMN "website" TEXT,
  ADD COLUMN "incorporationDate" TIMESTAMP(3),
  ADD COLUMN "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

CREATE INDEX "BusinessAccount_kybStatus_idx" ON "BusinessAccount"("kybStatus");

ALTER TABLE "KycSubmission"
  ADD COLUMN "provider" "VerificationProvider" NOT NULL DEFAULT 'MANUAL',
  ADD COLUMN "providerReference" TEXT,
  ADD COLUMN "riskLevel" "RiskLevel" NOT NULL DEFAULT 'UNKNOWN';

CREATE TABLE "BusinessRepresentative" (
  "id" TEXT NOT NULL,
  "businessAccountId" TEXT NOT NULL,
  "fullName" TEXT NOT NULL,
  "role" "BusinessRepresentativeRole" NOT NULL,
  "email" TEXT,
  "phone" TEXT,
  "ownershipPercentage" DECIMAL(5,2),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "BusinessRepresentative_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "BusinessRepresentative_businessAccountId_role_idx"
  ON "BusinessRepresentative"("businessAccountId", "role");

CREATE TABLE "KybSubmission" (
  "id" TEXT NOT NULL,
  "businessAccountId" TEXT NOT NULL,
  "status" "KycStatus" NOT NULL DEFAULT 'PENDING',
  "provider" "VerificationProvider" NOT NULL DEFAULT 'MANUAL',
  "providerReference" TEXT,
  "riskLevel" "RiskLevel" NOT NULL DEFAULT 'UNKNOWN',
  "legalBusinessName" TEXT NOT NULL,
  "registrationNumber" TEXT NOT NULL,
  "registrationCountry" TEXT NOT NULL,
  "businessAddress" TEXT NOT NULL,
  "reviewedByAdminId" TEXT,
  "reviewNotes" TEXT,
  "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "reviewedAt" TIMESTAMP(3),
  CONSTRAINT "KybSubmission_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "KybSubmission_businessAccountId_idx" ON "KybSubmission"("businessAccountId");
CREATE INDEX "KybSubmission_status_idx" ON "KybSubmission"("status");
CREATE INDEX "KybSubmission_provider_providerReference_idx" ON "KybSubmission"("provider", "providerReference");

CREATE TABLE "KybDocument" (
  "id" TEXT NOT NULL,
  "kybSubmissionId" TEXT NOT NULL,
  "documentType" TEXT NOT NULL,
  "storageKey" TEXT NOT NULL,
  "uploadedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "KybDocument_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AuthToken" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "purpose" "AuthTokenPurpose" NOT NULL,
  "tokenHash" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "usedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AuthToken_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AuthToken_tokenHash_key" ON "AuthToken"("tokenHash");
CREATE INDEX "AuthToken_userId_purpose_createdAt_idx" ON "AuthToken"("userId", "purpose", "createdAt");
CREATE INDEX "AuthToken_purpose_expiresAt_idx" ON "AuthToken"("purpose", "expiresAt");

CREATE TABLE "ComplianceCase" (
  "id" TEXT NOT NULL,
  "userId" TEXT,
  "businessAccountId" TEXT,
  "caseType" "ComplianceCaseType" NOT NULL,
  "status" "ComplianceCaseStatus" NOT NULL DEFAULT 'OPEN',
  "riskLevel" "RiskLevel" NOT NULL DEFAULT 'UNKNOWN',
  "title" TEXT NOT NULL,
  "reason" TEXT,
  "provider" "VerificationProvider",
  "providerReference" TEXT,
  "assignedAdminId" TEXT,
  "metadata" JSONB,
  "resolvedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ComplianceCase_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ComplianceCase_status_createdAt_idx" ON "ComplianceCase"("status", "createdAt");
CREATE INDEX "ComplianceCase_caseType_riskLevel_idx" ON "ComplianceCase"("caseType", "riskLevel");
CREATE INDEX "ComplianceCase_userId_idx" ON "ComplianceCase"("userId");
CREATE INDEX "ComplianceCase_businessAccountId_idx" ON "ComplianceCase"("businessAccountId");

ALTER TABLE "BusinessRepresentative"
  ADD CONSTRAINT "BusinessRepresentative_businessAccountId_fkey"
  FOREIGN KEY ("businessAccountId") REFERENCES "BusinessAccount"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "KybSubmission"
  ADD CONSTRAINT "KybSubmission_businessAccountId_fkey"
  FOREIGN KEY ("businessAccountId") REFERENCES "BusinessAccount"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "KybSubmission"
  ADD CONSTRAINT "KybSubmission_reviewedByAdminId_fkey"
  FOREIGN KEY ("reviewedByAdminId") REFERENCES "AdminUser"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "KybDocument"
  ADD CONSTRAINT "KybDocument_kybSubmissionId_fkey"
  FOREIGN KEY ("kybSubmissionId") REFERENCES "KybSubmission"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "AuthToken"
  ADD CONSTRAINT "AuthToken_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ComplianceCase"
  ADD CONSTRAINT "ComplianceCase_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "ComplianceCase"
  ADD CONSTRAINT "ComplianceCase_businessAccountId_fkey"
  FOREIGN KEY ("businessAccountId") REFERENCES "BusinessAccount"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "ComplianceCase"
  ADD CONSTRAINT "ComplianceCase_assignedAdminId_fkey"
  FOREIGN KEY ("assignedAdminId") REFERENCES "AdminUser"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
