CREATE TYPE "BusinessAccessMode" AS ENUM ('LINKED_TO_PERSONAL', 'INDEPENDENT');

ALTER TABLE "User"
  ADD COLUMN "firstName" TEXT,
  ADD COLUMN "middleName" TEXT,
  ADD COLUMN "lastName" TEXT,
  ADD COLUMN "dateOfBirth" TIMESTAMP(3),
  ADD COLUMN "nationality" TEXT,
  ADD COLUMN "phoneCountryCode" TEXT,
  ADD COLUMN "addressLine1" TEXT,
  ADD COLUMN "addressLine2" TEXT,
  ADD COLUMN "city" TEXT,
  ADD COLUMN "stateRegion" TEXT,
  ADD COLUMN "postalCode" TEXT,
  ADD COLUMN "registrationConsentAt" TIMESTAMP(3);

ALTER TABLE "BusinessAccount"
  ADD COLUMN "accessMode" "BusinessAccessMode" NOT NULL DEFAULT 'INDEPENDENT',
  ADD COLUMN "businessCity" TEXT,
  ADD COLUMN "businessStateRegion" TEXT,
  ADD COLUMN "businessPostalCode" TEXT,
  ADD COLUMN "businessEmail" TEXT,
  ADD COLUMN "businessPhone" TEXT,
  ADD COLUMN "businessPhoneCountryCode" TEXT,
  ADD COLUMN "taxNumber" TEXT;
