"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { verifyPassword, hashPin, verifyPin, isValidFourDigitPin } from "@/lib/password";
import { transferFunds, payMerchant, LedgerError } from "@/lib/ledger";
import { initiateDeposit } from "@/lib/deposits";
import { initiateWithdrawal } from "@/lib/withdrawals";
import { sendMoneySchema, payMerchantSchema, depositSchema, withdrawalSchema, setPinSchema } from "@/lib/validation";
import { writeAuditLog } from "@/lib/audit";
import { previewInternalTransfer } from "@/lib/transfers";
import { transferPreviewSchema, exchangeCurrencySchema } from "@/lib/validation";
import { executeExchange } from "@/lib/exchange";

export interface FormState {
  error?: string;
  success?: string;
}

export interface TransferPreviewState extends FormState {
  preview?: {
    recipientAccountNumber: string;
    recipientName: string;
    classification: "DOMESTIC" | "CROSS_BORDER";
    currencyCode: string;
    amount: string;
    estimatedFeeAmount: string;
    estimatedTotalDebit: string;
    recipientAmount: string;
    availableBalance: string;
  };
}

export async function previewTransferAction(
  _prev: TransferPreviewState,
  formData: FormData
): Promise<TransferPreviewState> {
  const user = await requireUser();
  const parsed = transferPreviewSchema.safeParse({
    recipientAccountNumber: formData.get("recipientAccountNumber"),
    amount: formData.get("amount"),
    currencyCode: formData.get("currencyCode")
  });
  if (!parsed.success) {
    return { error: parsed.error.errors[0]?.message ?? "Invalid transfer." };
  }

  try {
    const result = await previewInternalTransfer({
      senderUserId: user.id,
      recipientAccountNumber: parsed.data.recipientAccountNumber,
      amount: parsed.data.amount,
      currencyCode: parsed.data.currencyCode
    });
    return {
      preview: {
        recipientAccountNumber: result.recipient.accountNumber,
        recipientName: result.recipient.displayName,
        classification: result.classification as "DOMESTIC" | "CROSS_BORDER",
        currencyCode: result.currencyCode,
        amount: result.amount,
        estimatedFeeAmount: result.estimatedFeeAmount,
        estimatedTotalDebit: result.estimatedTotalDebit,
        recipientAmount: result.recipientAmount,
        availableBalance: result.availableBalance
      }
    };
  } catch (err) {
    if (err instanceof LedgerError) return { error: err.message };
    return { error: err instanceof Error ? err.message : "Could not preview transfer." };
  }
}

export async function assertTransactionPin(userId: string, pin: string) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  if (!user.transactionPinHash) {
    throw new LedgerError("PIN_NOT_SET", "Set a transaction PIN in Settings before sending money.");
  }
  if (user.pinLockedUntil && user.pinLockedUntil > new Date()) {
    throw new LedgerError("PIN_LOCKED", "Too many incorrect PIN attempts. Try again later or contact support.");
  }
  const ok = await verifyPin(pin, user.transactionPinHash);
  if (!ok) {
    const attempts = user.pinFailedAttempts + 1;
    await prisma.user.update({
      where: { id: userId },
      data: {
        pinFailedAttempts: attempts,
        pinLockedUntil: attempts >= 5 ? new Date(Date.now() + 15 * 60 * 1000) : user.pinLockedUntil
      }
    });
    throw new LedgerError("INVALID_PIN", "Incorrect transaction PIN.");
  }
  if (user.pinFailedAttempts > 0) {
    await prisma.user.update({ where: { id: userId }, data: { pinFailedAttempts: 0, pinLockedUntil: null } });
  }
}

export async function sendMoneyAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = sendMoneySchema.safeParse({
    recipientAccountNumber: formData.get("recipientAccountNumber"),
    amount: formData.get("amount"),
    currencyCode: formData.get("currencyCode"),
    description: formData.get("description") || undefined,
    pin: formData.get("pin")
  });
  if (!parsed.success) return { error: parsed.error.errors[0]?.message ?? "Invalid input" };

  try {
    await assertTransactionPin(user.id, parsed.data.pin);
    const result = await transferFunds({
      senderUserId: user.id,
      recipientAccountNumber: parsed.data.recipientAccountNumber,
      currencyCode: parsed.data.currencyCode,
      amount: parsed.data.amount,
      description: parsed.data.description
    });
    revalidatePath("/dashboard");
    return { success: `Sent. Reference ${result.reference}.` };
  } catch (err) {
    if (err instanceof LedgerError) return { error: err.message };
    console.error(err);
    return { error: "Something went wrong. Please try again." };
  }
}

export async function payMerchantAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = payMerchantSchema.safeParse({
    merchantCode: formData.get("merchantCode"),
    amount: formData.get("amount"),
    currencyCode: formData.get("currencyCode"),
    description: formData.get("description") || undefined,
    pin: formData.get("pin")
  });
  if (!parsed.success) return { error: parsed.error.errors[0]?.message ?? "Invalid input" };

  try {
    await assertTransactionPin(user.id, parsed.data.pin);
    const result = await payMerchant({
      payerUserId: user.id,
      merchantCode: parsed.data.merchantCode,
      currencyCode: parsed.data.currencyCode,
      amount: parsed.data.amount,
      description: parsed.data.description
    });
    revalidatePath("/dashboard");
    return { success: `Payment sent. Reference ${result.reference}.` };
  } catch (err) {
    if (err instanceof LedgerError) return { error: err.message };
    console.error(err);
    return { error: "Something went wrong. Please try again." };
  }
}

export async function depositAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = depositSchema.safeParse({
    amount: formData.get("amount"),
    currencyCode: formData.get("currencyCode"),
    channel: formData.get("channel"),
    providerKey: formData.get("providerKey") || undefined,
    payerMsisdnOrAccount: formData.get("payerMsisdnOrAccount") || undefined
  });
  if (!parsed.success) return { error: parsed.error.errors[0]?.message ?? "Invalid input" };

  try {
    const result = await initiateDeposit({ userId: user.id, ...parsed.data });
    if (result.bankInstructions) {
      const b = result.bankInstructions;
      return {
        success:
          `Bank funding reference ${b.reference}. Transfer ${b.currencyCode} ${b.amount} to ${b.bankName}, account name ${b.accountName}, account number ${b.accountNumber}. Use the SawaPay reference exactly. Funds remain pending until bank reconciliation.`
      };
    }
    return {
      success:
        result.status === "PENDING"
          ? `Deposit request created (reference ${result.reference}). It will complete once the provider confirms the payment.`
          : `Deposit request created (reference ${result.reference}).`
    };
  } catch (err) {
    if (err instanceof LedgerError) return { error: err.message };
    if (err instanceof Error) return { error: err.message };
    return { error: "Something went wrong. Please try again." };
  }
}

export async function withdrawAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = withdrawalSchema.safeParse({
    amount: formData.get("amount"),
    currencyCode: formData.get("currencyCode"),
    channel: formData.get("channel"),
    destinationDetail: formData.get("destinationDetail"),
    providerKey: formData.get("providerKey") || undefined,
    beneficiaryName: formData.get("beneficiaryName") || undefined,
    bankName: formData.get("bankName") || undefined,
    bankCode: formData.get("bankCode") || undefined,
    pin: formData.get("pin")
  });
  if (!parsed.success) return { error: parsed.error.errors[0]?.message ?? "Invalid input" };

  try {
    await assertTransactionPin(user.id, parsed.data.pin);
    const result = await initiateWithdrawal({ userId: user.id, ...parsed.data });
    revalidatePath("/dashboard");
    return { success: `Withdrawal request created (reference ${result.reference}). Status: ${result.status}.` };
  } catch (err) {
    if (err instanceof LedgerError) return { error: err.message };
    if (err instanceof Error) return { error: err.message };
    return { error: "Something went wrong. Please try again." };
  }
}

export async function exchangeCurrencyAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = exchangeCurrencySchema.safeParse({
    fromCurrencyCode: formData.get("fromCurrencyCode"),
    toCurrencyCode: formData.get("toCurrencyCode"),
    amount: formData.get("amount"),
    pin: formData.get("pin")
  });
  if (!parsed.success) return { error: parsed.error.errors[0]?.message ?? "Invalid exchange." };

  try {
    await assertTransactionPin(user.id, parsed.data.pin);
    const result = await executeExchange({
      userId: user.id,
      fromCurrencyCode: parsed.data.fromCurrencyCode,
      toCurrencyCode: parsed.data.toCurrencyCode,
      amount: parsed.data.amount
    });
    revalidatePath("/dashboard");
    revalidatePath("/dashboard/exchange");
    return { success: `Converted ${result.sourceAmount} ${result.fromCurrencyCode} to ${result.destinationAmount} ${result.toCurrencyCode}. Reference ${result.reference}.` };
  } catch (err) {
    if (err instanceof LedgerError) return { error: err.message };
    return { error: err instanceof Error ? err.message : "Currency exchange failed." };
  }
}

export async function setPinAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = setPinSchema.safeParse({
    pin: formData.get("pin"),
    currentPassword: formData.get("currentPassword")
  });
  if (!parsed.success) return { error: parsed.error.errors[0]?.message ?? "Invalid input" };
  if (!isValidFourDigitPin(parsed.data.pin)) return { error: "PIN must be exactly 4 digits." };

  const fullUser = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
  const ok = await verifyPassword(parsed.data.currentPassword, fullUser.passwordHash);
  if (!ok) return { error: "Incorrect password." };

  if (fullUser.transactionPinHash) {
    return {
      error:
        "You already have a transaction PIN set. To change it, contact SawaPay support for identity verification — PIN changes are not self-service."
    };
  }

  const pinHash = await hashPin(parsed.data.pin);
  await prisma.user.update({ where: { id: user.id }, data: { transactionPinHash: pinHash } });
  await writeAuditLog({ actorType: "user", actorId: user.id, action: "pin.set" });

  return { success: "Transaction PIN set." };
}
