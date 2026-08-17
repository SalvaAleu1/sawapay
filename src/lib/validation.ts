import { z } from "zod";
import { SUPPORTED_CURRENCIES } from "@/lib/currency";

const currencyCode = z.enum(
  SUPPORTED_CURRENCIES.map((c) => c.code) as [string, ...string[]]
);

export const registerSchema = z.object({
  fullName: z.string().min(2).max(120),
  email: z.string().email(),
  phone: z.string().min(7).max(20).optional(),
  password: z.string().min(10).max(200),
  accountType: z.enum(["PERSONAL", "BUSINESS"])
});

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1)
});

export const setPinSchema = z.object({
  pin: z.string().regex(/^\d{4}$/, "PIN must be exactly 4 digits"),
  currentPassword: z.string().min(1)
});

export const sendMoneySchema = z.object({
  recipientAccountNumber: z.string().regex(/^SP\d+$/, "Invalid SawaPay account number"),
  amount: z.coerce.number().positive(),
  currencyCode,
  description: z.string().max(280).optional(),
  pin: z.string().regex(/^\d{4}$/),
  isCrossBorder: z.boolean().optional()
});

export const payMerchantSchema = z.object({
  merchantCode: z.string().regex(/^SPM\d+$/, "Invalid merchant code"),
  amount: z.coerce.number().positive(),
  currencyCode,
  description: z.string().max(280).optional(),
  pin: z.string().regex(/^\d{4}$/)
});

export const depositSchema = z.object({
  amount: z.coerce.number().positive(),
  currencyCode,
  channel: z.enum(["mobile_money", "bank", "other"]),
  providerKey: z.string().optional(),
  payerMsisdnOrAccount: z.string().optional()
});

export const withdrawalSchema = z.object({
  amount: z.coerce.number().positive(),
  currencyCode,
  channel: z.enum(["mobile_money_vendor", "bank", "agent"]),
  destinationDetail: z.string().min(3).max(120),
  providerKey: z.string().optional(),
  pin: z.string().regex(/^\d{4}$/)
});

export const kycPersonalSchema = z.object({
  dateOfBirth: z.string(),
  nationality: z.string().min(2),
  idType: z.enum(["passport", "national_id"]),
  idNumber: z.string().min(3),
  addressLine: z.string().min(3)
});

export const kybBusinessSchema = z.object({
  legalBusinessName: z.string().min(2),
  tradingName: z.string().optional(),
  registrationNumber: z.string().min(2),
  businessAddress: z.string().min(3)
});

export const createApplicationSchema = z.object({
  name: z.string().min(2).max(80)
});

export const createWebhookSchema = z.object({
  applicationId: z.string().min(1),
  url: z.string().url()
});

export const exchangeRateUpdateSchema = z.object({
  baseCurrencyCode: currencyCode,
  quoteCurrencyCode: currencyCode,
  buyRate: z.coerce.number().positive(),
  sellRate: z.coerce.number().positive()
});

export const kycReviewSchema = z.object({
  kycSubmissionId: z.string().min(1),
  decision: z.enum(["APPROVED", "REJECTED", "REQUIRES_MORE_INFO"]),
  notes: z.string().max(500).optional()
});

export const paymentLinkSchema = z.object({
  title: z.string().min(2).max(120),
  amount: z.coerce.number().positive(),
  currencyCode,
  description: z.string().max(280).optional()
});
