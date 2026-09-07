import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import {
  isMerchantCode,
  isPersonalAccountNumber,
  normalizeSawaPayIdentifier
} from "@/lib/accountNumber";
import { SawaPayError } from "@/lib/core/errors";

type Tx = Prisma.TransactionClient | typeof prisma;

export type ResolvedPaymentIdentity =
  | {
      kind: "PERSONAL";
      identifier: string;
      userId: string;
      displayName: string;
      countryCode: string | null;
    }
  | {
      kind: "BUSINESS";
      identifier: string;
      userId: string;
      businessAccountId: string;
      displayName: string;
      countryCode: string | null;
    };

export async function resolvePaymentIdentity(
  rawIdentifier: string,
  tx: Tx = prisma
): Promise<ResolvedPaymentIdentity> {
  const identifier = normalizeSawaPayIdentifier(rawIdentifier);

  if (isPersonalAccountNumber(identifier)) {
    const account = await tx.personalAccount.findUnique({
      where: { accountNumber: identifier },
      include: { user: true }
    });
    if (!account || account.user.status !== "ACTIVE") {
      throw new SawaPayError({
        code: "PAYMENT_IDENTITY_NOT_FOUND",
        message: "SawaPay account was not found or is not active.",
        statusCode: 404
      });
    }
    return {
      kind: "PERSONAL",
      identifier,
      userId: account.userId,
      displayName: account.user.fullName,
      countryCode: account.user.countryCode
    };
  }

  if (isMerchantCode(identifier)) {
    const business = await tx.businessAccount.findUnique({
      where: { merchantCode: identifier },
      include: { user: true }
    });
    if (
      !business ||
      business.kybStatus !== "APPROVED" ||
      business.user.status !== "ACTIVE"
    ) {
      throw new SawaPayError({
        code: "PAYMENT_IDENTITY_NOT_FOUND",
        message: "SawaPay merchant was not found or is not active.",
        statusCode: 404
      });
    }
    return {
      kind: "BUSINESS",
      identifier,
      userId: business.userId,
      businessAccountId: business.id,
      displayName: business.tradingName || business.legalBusinessName,
      countryCode: business.user.countryCode
    };
  }

  throw new SawaPayError({
    code: "INVALID_PAYMENT_IDENTITY",
    message: "Enter a valid SawaPay account number or merchant code."
  });
}
