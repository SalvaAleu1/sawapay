import { z } from "zod";
import { SUPPORTED_CURRENCIES } from "@/lib/currency";

const currencyCode = z.enum(
  SUPPORTED_CURRENCIES.map((c) => c.code) as [string, ...string[]]
);

function isAdultDate(value: string) {
  const date = new Date(value + "T00:00:00Z");
  if (Number.isNaN(date.getTime())) return false;
  const today = new Date();
  let age = today.getUTCFullYear() - date.getUTCFullYear();
  const month = today.getUTCMonth() - date.getUTCMonth();
  if (month < 0 || (month === 0 && today.getUTCDate() < date.getUTCDate())) age -= 1;
  return age >= 18 && age <= 120;
}

const phoneCountryCode = z.string().trim().regex(/^\+[1-9]\d{0,3}$/, "Choose a valid calling code");
const localPhoneNumber = z.string().trim().regex(/^[0-9][0-9\s-]{5,18}[0-9]$/, "Enter a valid phone number");

export const registerSchema = z.object({
  firstName: z.string().trim().min(2).max(60),
  middleName: z.string().trim().max(60).optional(),
  lastName: z.string().trim().min(2).max(60),
  dateOfBirth: z.string().refine(isAdultDate, "You must be at least 18 years old"),
  nationalityCountryCode: z.string().trim().regex(/^[A-Z]{2}$/, "Choose a nationality"),
  email: z.string().trim().email().transform((value) => value.toLowerCase()),
  phoneCountryCode,
  phoneNumber: localPhoneNumber,
  password: z.string().min(12, "Use at least 12 characters").max(200)
    .regex(/[A-Za-z]/, "Password must contain a letter")
    .regex(/[0-9]/, "Password must contain a number"),
  confirmPassword: z.string().min(1),
  accountType: z.enum(["PERSONAL", "BUSINESS"]),
  countryCode: z.string().trim().regex(/^[A-Z]{2}$/, "Choose a valid country"),
  addressLine1: z.string().trim().min(3).max(160),
  addressLine2: z.string().trim().max(160).optional(),
  city: z.string().trim().min(2).max(100),
  stateRegion: z.string().trim().min(2).max(100),
  postalCode: z.string().trim().max(30).optional(),
  registrationConsent: z.string().refine((value) => value === "on", "Confirm your registration details"),
  businessAccessMode: z.enum(["INDEPENDENT"]).optional(),
  businessName: z.string().trim().min(2).max(160).optional(),
  tradingName: z.string().trim().max(160).optional(),
  businessType: z.string().trim().min(2).max(80).optional(),
  industry: z.string().trim().min(2).max(120).optional(),
  businessEmail: z.union([z.string().trim().email(), z.literal("")]).optional(),
  businessPhoneCountryCode: phoneCountryCode.optional(),
  businessPhoneNumber: localPhoneNumber.optional(),
  registrationCountry: z.string().trim().regex(/^[A-Z]{2}$/).optional(),
  registrationNumber: z.string().trim().max(100).optional(),
  businessAddress: z.string().trim().min(3).max(240).optional(),
  businessCity: z.string().trim().min(2).max(100).optional(),
  website: z.union([z.string().trim().url(), z.literal("")]).optional()
}).superRefine((data, ctx) => {
  if (data.password !== data.confirmPassword) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["confirmPassword"], message: "Passwords do not match." });
  }
  if (data.accountType === "BUSINESS") {
    const required: Array<[keyof typeof data, string]> = [
      ["businessAccessMode", "Choose how the business account will operate."],
      ["businessName", "Business legal name is required."],
      ["businessType", "Business type is required."],
      ["industry", "Industry is required."],
      ["businessEmail", "Business email is required."],
      ["businessPhoneCountryCode", "Business calling code is required."],
      ["businessPhoneNumber", "Business phone number is required."],
      ["registrationCountry", "Registration country is required."],
      ["businessAddress", "Business address is required."],
      ["businessCity", "Business city is required."]
    ];
    for (const [key, message] of required) {
      if (!data[key]) ctx.addIssue({ code: z.ZodIssueCode.custom, path: [key as string], message });
    }
  }
});

export const linkedBusinessSchema = z.object({
  currentPassword: z.string().min(1),
  legalBusinessName: z.string().trim().min(2).max(160),
  tradingName: z.string().trim().max(160).optional(),
  businessType: z.string().trim().min(2).max(80),
  industry: z.string().trim().min(2).max(120),
  businessEmail: z.string().trim().email(),
  businessPhoneCountryCode: phoneCountryCode,
  businessPhoneNumber: localPhoneNumber,
  registrationCountry: z.string().trim().regex(/^[A-Z]{2}$/),
  registrationNumber: z.string().trim().max(100).optional(),
  businessAddress: z.string().trim().min(3).max(240),
  businessCity: z.string().trim().min(2).max(100),
  businessStateRegion: z.string().trim().max(100).optional(),
  businessPostalCode: z.string().trim().max(30).optional(),
  website: z.union([z.string().trim().url(), z.literal("")]).optional(),
  representativeRole: z.enum(["DIRECTOR", "BENEFICIAL_OWNER", "AUTHORIZED_SIGNATORY"]),
  ownershipPercentage: z.union([z.coerce.number().min(0).max(100), z.nan()]).optional(),
  confirmation: z.string().refine((value) => value === "on", "Confirm you are authorized to create this business account")
});

export const loginSchema = z.object({
  email: z.string().trim().email().transform((value) => value.toLowerCase()),
  password: z.string().min(1)
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email().transform((value) => value.toLowerCase())
});

export const resetPasswordSchema = z.object({
  token: z.string().min(20),
  password: z.string().min(10).max(200)
});

export const authTokenSchema = z.object({ token: z.string().min(20) });

export const mfaCodeSchema = z.object({
  code: z.string().regex(/^\d{6}$/, "Enter the 6-digit authenticator code")
});

export const mfaSetupSchema = z.object({
  currentPassword: z.string().min(1)
});

export const mfaConfirmSchema = z.object({
  code: z.string().regex(/^\d{6}$/)
});

export const mfaDisableSchema = z.object({
  currentPassword: z.string().min(1),
  code: z.string().regex(/^\d{6}$/)
});

export const setPinSchema = z.object({
  pin: z.string().regex(/^\d{4}$/, "PIN must be exactly 4 digits"),
  currentPassword: z.string().min(1)
});

export const sendMoneySchema = z.object({
  recipientAccountNumber: z
    .string()
    .trim()
    .transform((value) => value.toUpperCase())
    .pipe(z.string().regex(/^SP\d{6,}$/, "Invalid SawaPay account number")),
  amount: z.coerce.number().positive(),
  currencyCode,
  description: z.string().max(280).optional(),
  pin: z.string().regex(/^\d{4}$/)
});

export const transferPreviewSchema = sendMoneySchema.omit({
  pin: true,
  description: true
});

export const payMerchantSchema = z.object({
  merchantCode: z
    .string()
    .trim()
    .transform((value) => value.toUpperCase())
    .pipe(z.string().regex(/^SPM\d{5,}$/, "Invalid merchant code")),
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

const withdrawalBaseSchema = z.object({
  amount: z.coerce.number().positive(),
  currencyCode,
  channel: z.enum(["mobile_money_vendor", "bank", "agent"]),
  destinationDetail: z.string().min(3).max(120),
  providerKey: z.string().optional(),
  beneficiaryName: z.string().trim().min(2).max(160).optional(),
  bankName: z.string().trim().min(2).max(160).optional(),
  bankCode: z.string().trim().max(40).optional(),
  pin: z.string().regex(/^\d{4}$/)
});

function validateBankWithdrawal(
  data: z.infer<typeof withdrawalBaseSchema>,
  ctx: z.RefinementCtx
) {
  if (data.channel === "bank") {
    if (!data.beneficiaryName) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["beneficiaryName"], message: "Beneficiary name is required for bank withdrawal." });
    }
    if (!data.bankName) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["bankName"], message: "Bank name is required for bank withdrawal." });
    }
  }
}

export const withdrawalSchema = withdrawalBaseSchema.superRefine(validateBankWithdrawal);

export const apiWithdrawalSchema = withdrawalBaseSchema
  .omit({ pin: true })
  .superRefine((data, ctx) =>
    validateBankWithdrawal({ ...data, pin: "0000" }, ctx)
  );

export const kycPersonalSchema = z.object({
  dateOfBirth: z.string().refine((value) => !Number.isNaN(Date.parse(value)), "Enter a valid date of birth"),
  nationality: z.string().trim().min(2),
  idType: z.enum(["passport", "national_id", "drivers_license", "resident_card"]),
  idNumber: z.string().trim().min(3).max(80),
  addressLine: z.string().trim().min(3).max(240)
});

export const kybBusinessSchema = z.object({
  legalBusinessName: z.string().trim().min(2).max(160),
  tradingName: z.string().trim().max(160).optional(),
  registrationNumber: z.string().trim().min(2).max(100),
  registrationCountry: z.string().trim().regex(/^[A-Z]{2}$/),
  businessAddress: z.string().trim().min(3).max(240),
  businessType: z.string().trim().min(2).max(80),
  industry: z.string().trim().min(2).max(120),
  website: z.union([z.string().trim().url(), z.literal("")]).optional(),
  representativeName: z.string().trim().min(2).max(120),
  representativeRole: z.enum(["DIRECTOR", "BENEFICIAL_OWNER", "AUTHORIZED_SIGNATORY"]),
  ownershipPercentage: z.union([z.coerce.number().min(0).max(100), z.nan()]).optional()
});

export const kybReviewSchema = z.object({
  kybSubmissionId: z.string().min(1),
  decision: z.enum(["APPROVED", "REJECTED", "REQUIRES_MORE_INFO"]),
  notes: z.string().max(500).optional()
});

export const adminPinResetSchema = z.object({
  userId: z.string().min(1)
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

export const exchangeCurrencySchema = z.object({
  fromCurrencyCode: currencyCode,
  toCurrencyCode: currencyCode,
  amount: z.coerce.number().positive(),
  pin: z.string().regex(/^\d{4}$/, "PIN must be exactly 4 digits")
}).refine((value) => value.fromCurrencyCode !== value.toCurrencyCode, {
  message: "Choose two different currencies."
});

export const kycReviewSchema = z.object({
  kycSubmissionId: z.string().min(1),
  decision: z.enum(["APPROVED", "REJECTED", "REQUIRES_MORE_INFO"]),
  notes: z.string().max(500).optional()
});

export const paymentLinkSchema = z.object({
  title: z.string().trim().min(2).max(120),
  amount: z.coerce.number().positive(),
  currencyCode,
  description: z.string().trim().max(280).optional(),
  expiresAt: z.string().optional().refine(
    (value) => !value || !Number.isNaN(Date.parse(value)),
    "Enter a valid expiry date."
  )
});

export const paymentAttemptSchema = z.object({
  attemptId: z.string().uuid("Invalid payment attempt."),
  pin: z.string().regex(/^\d{4}$/, "Enter your 4-digit transaction PIN.")
});

export const merchantQrPaymentSchema = paymentAttemptSchema.extend({
  merchantCode: z.string().trim().transform((value) => value.toUpperCase())
    .pipe(z.string().regex(/^SPM\d{5,}$/, "Invalid merchant code.")),
  amount: z.coerce.number().positive(),
  currencyCode
});

export const refundRequestSchema = z.object({
  originalTransactionId: z.string().min(1),
  amount: z.coerce.number().positive(),
  reason: z.string().trim().max(280).optional()
});

export const refundFormSchema = refundRequestSchema.extend({
  attemptId: z.string().uuid("Invalid refund attempt."),
  pin: z.string().regex(/^\d{4}$/, "Enter your 4-digit transaction PIN.")
});


export const pricingRuleCreateSchema = z.object({
  name: z.string().trim().min(2).max(120),
  operation: z.enum([
    "STANDARD_TRANSFER","CROSS_BORDER_TRANSFER","MERCHANT_PAYMENT",
    "DEPOSIT","WITHDRAWAL","CARD_PAYMENT","PAYOUT","REFUND"
  ]),
  providerKey: z.string().trim().max(80).optional(),
  currencyCode: z.string().trim().max(8).optional(),
  countryCode: z.string().trim().regex(/^[A-Z]{2}$/).optional(),
  networkCostBps: z.coerce.number().int().min(0).max(10000),
  operationalCostBps: z.coerce.number().int().min(0).max(10000),
  operationalCostFlat: z.coerce.number().min(0),
  riskBufferMaxBps: z.coerce.number().int().min(0).max(10000),
  marginBps: z.coerce.number().int().min(0).max(10000),
  minimumEffectiveBps: z.coerce.number().int().min(0).max(10000),
  maximumEffectiveBps: z.coerce.number().int().min(0).max(10000),
  chargeMode: z.enum(["SENDER_ADDED","RECIPIENT_DEDUCTED","PLATFORM_ABSORBED"]),
  priority: z.coerce.number().int().min(-1000).max(1000)
}).refine((v) => v.maximumEffectiveBps >= v.minimumEffectiveBps, {
  message: "Maximum fee guardrail must be at least the minimum guardrail."
});

export const riskRuleCreateSchema = z.object({
  key: z.string().trim().min(2).max(100).regex(/^[a-z0-9_]+$/),
  name: z.string().trim().min(2).max(160),
  metric: z.enum([
    "SINGLE_AMOUNT_USD","WINDOW_VOLUME_USD","WINDOW_COUNT",
    "FAILED_PIN_ATTEMPTS","OPEN_HIGH_RISK_CASES"
  ]),
  operation: z.union([
    z.enum([
      "STANDARD_TRANSFER","CROSS_BORDER_TRANSFER","MERCHANT_PAYMENT",
      "DEPOSIT","WITHDRAWAL","CARD_PAYMENT","PAYOUT","REFUND"
    ]),
    z.literal("")
  ]).optional(),
  threshold: z.coerce.number().min(0),
  windowSeconds: z.union([z.coerce.number().int().positive(), z.nan()]).optional(),
  action: z.enum(["ALLOW","REVIEW","BLOCK"]),
  scoreImpact: z.coerce.number().int().min(0).max(100),
  priority: z.coerce.number().int().min(-1000).max(1000)
});

export const paymentRouteCreateSchema = z.object({
  providerKey: z.string().trim().min(1).max(80),
  flow: z.enum(["COLLECTION","PAYOUT"]),
  currencyCode: currencyCode,
  countryCode: z.union([z.string().trim().regex(/^[A-Z]{2}$/), z.literal("")]).optional(),
  minAmount: z.union([z.coerce.number().min(0), z.nan()]).optional(),
  maxAmount: z.union([z.coerce.number().positive(), z.nan()]).optional(),
  providerCostBps: z.coerce.number().int().min(0).max(10000),
  providerCostFlat: z.coerce.number().min(0),
  priority: z.coerce.number().int().min(-1000).max(1000),
  successRateBps: z.coerce.number().int().min(0).max(10000),
  averageLatencyMs: z.union([z.coerce.number().int().min(0), z.nan()]).optional()
}).refine((v) => {
  if (typeof v.minAmount !== "number" || Number.isNaN(v.minAmount)) return true;
  if (typeof v.maxAmount !== "number" || Number.isNaN(v.maxAmount)) return true;
  return v.maxAmount >= v.minAmount;
}, { message: "Maximum route amount must be at least minimum route amount." });

export const toggleIdSchema = z.object({ id: z.string().min(1) });

export const routeHealthSchema = z.object({
  id: z.string().min(1),
  health: z.enum(["UNKNOWN","HEALTHY","DEGRADED","DOWN"])
});


export const bankSettlementAccountSchema = z.object({
  bankName: z.string().trim().min(2).max(160),
  accountName: z.string().trim().min(2).max(160),
  accountNumber: z.string().trim().min(4).max(80),
  currencyCode,
  countryCode: z.string().trim().regex(/^[A-Z]{2}$/),
  bankCode: z.string().trim().max(40).optional(),
  branchCode: z.string().trim().max(40).optional(),
  swiftCode: z.string().trim().max(20).optional()
});

export const bankReconciliationSchema = z.object({
  fundingReference: z.string().trim().min(4).max(80),
  externalReference: z.string().trim().min(2).max(120),
  amount: z.coerce.number().positive(),
  currencyCode
});

export const settlementBatchCreateSchema = z.object({
  currencyCode,
  bankSettlementAccountId: z.string().min(1)
});

export const settlementBatchSubmitSchema = z.object({
  batchId: z.string().min(1)
});

export const settlementItemSettleSchema = z.object({
  itemId: z.string().min(1),
  externalReference: z.string().trim().min(2).max(120)
});
