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
  adminPinResetSchema,
  pricingRuleCreateSchema,
  riskRuleCreateSchema,
  paymentRouteCreateSchema,
  toggleIdSchema,
  routeHealthSchema,
  bankSettlementAccountSchema,
  bankReconciliationSchema,
  settlementBatchCreateSchema,
  settlementBatchSubmitSchema,
  settlementItemSettleSchema
} from "@/lib/validation";
import { writeAuditLog } from "@/lib/audit";
import { generatePersonalAccountNumber, generateMerchantCode } from "@/lib/accountNumber";
import { refreshUserActivation } from "@/lib/onboarding/activation";
import { registerBankSettlementAccount } from "@/lib/bank/instructions";
import { createNotification } from "@/lib/notifications";
import {
  reconcileBankDeposit,
  createSettlementBatch,
  submitSettlementBatch,
  settleSettlementItem
} from "@/lib/bank/settlement";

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

  await createNotification({
    userId: submission.userId,
    category: "compliance",
    title: `KYC ${parsed.data.decision === "APPROVED" ? "approved" : parsed.data.decision === "REJECTED" ? "rejected" : "needs more information"}`,
    body: parsed.data.notes || (parsed.data.decision === "APPROVED" ? "Your identity verification was approved." : parsed.data.decision === "REJECTED" ? "Your identity verification was not approved. Contact SawaPay support if you need clarification." : "SawaPay compliance needs more information before completing your identity verification."),
    email: true
  }).catch((error) => console.error("notification enqueue failed", error));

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

  await createNotification({
    userId: submission.businessAccount.userId,
    category: "compliance",
    title: `KYB ${parsed.data.decision === "APPROVED" ? "approved" : parsed.data.decision === "REJECTED" ? "rejected" : "needs more information"}`,
    body: parsed.data.notes || (parsed.data.decision === "APPROVED" ? "Your business verification was approved and your merchant identity is active." : parsed.data.decision === "REJECTED" ? "Your business verification was not approved. Contact SawaPay support if you need clarification." : "SawaPay compliance needs more information before completing your business verification."),
    email: true
  }).catch((error) => console.error("notification enqueue failed", error));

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


export async function createPricingRuleAction(
  _prev: FormState,
  formData: FormData
): Promise<FormState> {
  const admin = await requireAdmin(["SUPER_ADMIN"]);
  const parsed = pricingRuleCreateSchema.safeParse({
    name: formData.get("name"),
    operation: formData.get("operation"),
    providerKey: formData.get("providerKey") || undefined,
    currencyCode: formData.get("currencyCode") || undefined,
    countryCode: formData.get("countryCode") || undefined,
    networkCostBps: formData.get("networkCostBps"),
    operationalCostBps: formData.get("operationalCostBps"),
    operationalCostFlat: formData.get("operationalCostFlat"),
    riskBufferMaxBps: formData.get("riskBufferMaxBps"),
    marginBps: formData.get("marginBps"),
    minimumEffectiveBps: formData.get("minimumEffectiveBps"),
    maximumEffectiveBps: formData.get("maximumEffectiveBps"),
    chargeMode: formData.get("chargeMode"),
    priority: formData.get("priority")
  });
  if (!parsed.success) return { error: parsed.error.errors[0]?.message ?? "Invalid pricing rule." };

  const rule = await prisma.pricingRule.create({ data: parsed.data });
  await writeAuditLog({
    actorType: "admin",
    adminUserId: admin.id,
    action: "pricing_rule.created",
    targetType: "PricingRule",
    targetId: rule.id,
    metadata: parsed.data
  });
  revalidatePath("/admin/pricing");
  return { success: "Pricing rule created." };
}

export async function togglePricingRuleAction(
  _prev: FormState,
  formData: FormData
): Promise<FormState> {
  const admin = await requireAdmin(["SUPER_ADMIN"]);
  const parsed = toggleIdSchema.safeParse({ id: formData.get("id") });
  if (!parsed.success) return { error: "Invalid pricing rule." };

  const current = await prisma.pricingRule.findUnique({ where: { id: parsed.data.id } });
  if (!current) return { error: "Pricing rule not found." };

  const updated = await prisma.pricingRule.update({
    where: { id: current.id },
    data: { isActive: !current.isActive }
  });
  await writeAuditLog({
    actorType: "admin",
    adminUserId: admin.id,
    action: "pricing_rule.toggled",
    targetType: "PricingRule",
    targetId: current.id,
    metadata: { isActive: updated.isActive }
  });
  revalidatePath("/admin/pricing");
  return { success: updated.isActive ? "Pricing rule enabled." : "Pricing rule disabled." };
}

export async function createRiskRuleAction(
  _prev: FormState,
  formData: FormData
): Promise<FormState> {
  const admin = await requireAdmin(["SUPER_ADMIN", "COMPLIANCE_ADMIN"]);
  const parsed = riskRuleCreateSchema.safeParse({
    key: formData.get("key"),
    name: formData.get("name"),
    metric: formData.get("metric"),
    operation: formData.get("operation") || undefined,
    threshold: formData.get("threshold"),
    windowSeconds: formData.get("windowSeconds") || undefined,
    action: formData.get("action"),
    scoreImpact: formData.get("scoreImpact"),
    priority: formData.get("priority")
  });
  if (!parsed.success) return { error: parsed.error.errors[0]?.message ?? "Invalid risk rule." };

  const data = {
    ...parsed.data,
    operation: parsed.data.operation || null,
    windowSeconds:
      typeof parsed.data.windowSeconds === "number" && !Number.isNaN(parsed.data.windowSeconds)
        ? parsed.data.windowSeconds
        : null
  };

  const rule = await prisma.riskRule.create({ data });
  await writeAuditLog({
    actorType: "admin",
    adminUserId: admin.id,
    action: "risk_rule.created",
    targetType: "RiskRule",
    targetId: rule.id,
    metadata: data
  });
  revalidatePath("/admin/risk");
  return { success: "Risk rule created." };
}

export async function toggleRiskRuleAction(
  _prev: FormState,
  formData: FormData
): Promise<FormState> {
  const admin = await requireAdmin(["SUPER_ADMIN", "COMPLIANCE_ADMIN"]);
  const parsed = toggleIdSchema.safeParse({ id: formData.get("id") });
  if (!parsed.success) return { error: "Invalid risk rule." };

  const current = await prisma.riskRule.findUnique({ where: { id: parsed.data.id } });
  if (!current) return { error: "Risk rule not found." };

  const updated = await prisma.riskRule.update({
    where: { id: current.id },
    data: { isActive: !current.isActive }
  });
  await writeAuditLog({
    actorType: "admin",
    adminUserId: admin.id,
    action: "risk_rule.toggled",
    targetType: "RiskRule",
    targetId: current.id,
    metadata: { isActive: updated.isActive }
  });
  revalidatePath("/admin/risk");
  return { success: updated.isActive ? "Risk rule enabled." : "Risk rule disabled." };
}

export async function createPaymentRouteAction(
  _prev: FormState,
  formData: FormData
): Promise<FormState> {
  const admin = await requireAdmin(["SUPER_ADMIN"]);
  const parsed = paymentRouteCreateSchema.safeParse({
    providerKey: formData.get("providerKey"),
    flow: formData.get("flow"),
    currencyCode: formData.get("currencyCode"),
    countryCode: formData.get("countryCode") || undefined,
    minAmount: formData.get("minAmount") || undefined,
    maxAmount: formData.get("maxAmount") || undefined,
    providerCostBps: formData.get("providerCostBps"),
    providerCostFlat: formData.get("providerCostFlat"),
    priority: formData.get("priority"),
    successRateBps: formData.get("successRateBps"),
    averageLatencyMs: formData.get("averageLatencyMs") || undefined
  });
  if (!parsed.success) return { error: parsed.error.errors[0]?.message ?? "Invalid payment route." };

  const provider = await prisma.paymentProviderConfig.findUnique({
    where: { key: parsed.data.providerKey }
  });
  if (!provider) return { error: "Provider configuration does not exist." };

  const route = await prisma.paymentRoute.create({
    data: {
      providerConfigId: provider.id,
      flow: parsed.data.flow,
      currencyCode: parsed.data.currencyCode,
      countryCode: parsed.data.countryCode || null,
      minAmount:
        typeof parsed.data.minAmount === "number" && !Number.isNaN(parsed.data.minAmount)
          ? parsed.data.minAmount
          : null,
      maxAmount:
        typeof parsed.data.maxAmount === "number" && !Number.isNaN(parsed.data.maxAmount)
          ? parsed.data.maxAmount
          : null,
      providerCostBps: parsed.data.providerCostBps,
      providerCostFlat: parsed.data.providerCostFlat,
      priority: parsed.data.priority,
      successRateBps: parsed.data.successRateBps,
      averageLatencyMs:
        typeof parsed.data.averageLatencyMs === "number" && !Number.isNaN(parsed.data.averageLatencyMs)
          ? parsed.data.averageLatencyMs
          : null
    }
  });

  await writeAuditLog({
    actorType: "admin",
    adminUserId: admin.id,
    action: "payment_route.created",
    targetType: "PaymentRoute",
    targetId: route.id,
    metadata: parsed.data
  });
  revalidatePath("/admin/routes");
  return { success: "Payment route created." };
}

export async function updateRouteHealthAction(
  _prev: FormState,
  formData: FormData
): Promise<FormState> {
  const admin = await requireAdmin(["SUPER_ADMIN"]);
  const parsed = routeHealthSchema.safeParse({
    id: formData.get("id"),
    health: formData.get("health")
  });
  if (!parsed.success) return { error: "Invalid route health update." };

  const updated = await prisma.paymentRoute.update({
    where: { id: parsed.data.id },
    data: { health: parsed.data.health, lastHealthAt: new Date() }
  });
  await writeAuditLog({
    actorType: "admin",
    adminUserId: admin.id,
    action: "payment_route.health_updated",
    targetType: "PaymentRoute",
    targetId: updated.id,
    metadata: { health: updated.health }
  });
  revalidatePath("/admin/routes");
  return { success: "Route health updated." };
}


export async function createBankSettlementAccountAction(
  _prev: FormState,
  formData: FormData
): Promise<FormState> {
  const admin = await requireAdmin(["SUPER_ADMIN"]);
  const parsed = bankSettlementAccountSchema.safeParse({
    bankName: formData.get("bankName"),
    accountName: formData.get("accountName"),
    accountNumber: formData.get("accountNumber"),
    currencyCode: formData.get("currencyCode"),
    countryCode: formData.get("countryCode"),
    bankCode: formData.get("bankCode") || undefined,
    branchCode: formData.get("branchCode") || undefined,
    swiftCode: formData.get("swiftCode") || undefined
  });
  if (!parsed.success) return { error: parsed.error.errors[0]?.message ?? "Invalid bank account." };

  const account = await registerBankSettlementAccount(parsed.data);
  await writeAuditLog({
    actorType: "admin",
    adminUserId: admin.id,
    action: "bank_settlement_account.created",
    targetType: "BankSettlementAccount",
    targetId: account.id,
    metadata: {
      bankName: account.bankName,
      currencyCode: account.currencyCode,
      countryCode: account.countryCode,
      accountNumberMasked: account.accountNumberMasked
    }
  });
  revalidatePath("/admin/settlements");
  return { success: "Bank settlement account registered." };
}

export async function reconcileBankDepositAction(
  _prev: FormState,
  formData: FormData
): Promise<FormState> {
  const admin = await requireAdmin(["SUPER_ADMIN", "SUPPORT_ADMIN"]);
  const parsed = bankReconciliationSchema.safeParse({
    fundingReference: formData.get("fundingReference"),
    externalReference: formData.get("externalReference"),
    amount: formData.get("amount"),
    currencyCode: formData.get("currencyCode")
  });
  if (!parsed.success) return { error: parsed.error.errors[0]?.message ?? "Invalid reconciliation." };

  try {
    const tx = await reconcileBankDeposit(parsed.data);
    await writeAuditLog({
      actorType: "admin",
      adminUserId: admin.id,
      action: "bank_deposit.reconciled",
      targetType: "Transaction",
      targetId: tx.id,
      metadata: {
        fundingReference: parsed.data.fundingReference,
        externalReference: parsed.data.externalReference
      }
    });
    revalidatePath("/admin/settlements");
    return { success: `Bank deposit reconciled. Transaction ${tx.reference} completed.` };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Bank reconciliation failed." };
  }
}

export async function createSettlementBatchAction(
  _prev: FormState,
  formData: FormData
): Promise<FormState> {
  const admin = await requireAdmin(["SUPER_ADMIN"]);
  const parsed = settlementBatchCreateSchema.safeParse({
    currencyCode: formData.get("currencyCode"),
    bankSettlementAccountId: formData.get("bankSettlementAccountId")
  });
  if (!parsed.success) return { error: parsed.error.errors[0]?.message ?? "Invalid settlement batch." };

  try {
    const batch = await createSettlementBatch({
      adminId: admin.id,
      currencyCode: parsed.data.currencyCode,
      bankSettlementAccountId: parsed.data.bankSettlementAccountId
    });
    await writeAuditLog({
      actorType: "admin",
      adminUserId: admin.id,
      action: "settlement_batch.created",
      targetType: "SettlementBatch",
      targetId: batch.id,
      metadata: { reference: batch.reference, itemCount: batch.itemCount }
    });
    revalidatePath("/admin/settlements");
    return { success: `Settlement batch ${batch.reference} created with ${batch.itemCount} item(s).` };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not create settlement batch." };
  }
}

export async function submitSettlementBatchAction(
  _prev: FormState,
  formData: FormData
): Promise<FormState> {
  const admin = await requireAdmin(["SUPER_ADMIN"]);
  const parsed = settlementBatchSubmitSchema.safeParse({ batchId: formData.get("batchId") });
  if (!parsed.success) return { error: "Invalid settlement batch." };

  try {
    const batch = await submitSettlementBatch(parsed.data.batchId);
    await writeAuditLog({
      actorType: "admin",
      adminUserId: admin.id,
      action: "settlement_batch.submitted",
      targetType: "SettlementBatch",
      targetId: batch.id,
      metadata: { reference: batch.reference }
    });
    revalidatePath("/admin/settlements");
    return { success: "Settlement batch marked submitted." };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not submit batch." };
  }
}

export async function settleSettlementItemAction(
  _prev: FormState,
  formData: FormData
): Promise<FormState> {
  const admin = await requireAdmin(["SUPER_ADMIN", "SUPPORT_ADMIN"]);
  const parsed = settlementItemSettleSchema.safeParse({
    itemId: formData.get("itemId"),
    externalReference: formData.get("externalReference")
  });
  if (!parsed.success) return { error: "Invalid settlement item." };

  try {
    const item = await settleSettlementItem(parsed.data);
    await writeAuditLog({
      actorType: "admin",
      adminUserId: admin.id,
      action: "settlement_item.settled",
      targetType: "SettlementItem",
      targetId: item.id,
      metadata: { externalReference: parsed.data.externalReference }
    });
    revalidatePath("/admin/settlements");
    return { success: "Bank payout settled and withdrawal completed." };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Could not settle payout." };
  }
}
