"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { verifyPassword } from "@/lib/password";
import { mfaSetupSchema, mfaConfirmSchema, mfaDisableSchema } from "@/lib/validation";
import { encryptSecret, decryptSecret } from "@/lib/security/secretBox";
import { createTotpUri, generateTotpSecret, verifyTotp } from "@/lib/security/totp";
import { writeAuditLog } from "@/lib/audit";

export interface SecurityFormState {
  error?: string;
  success?: string;
  secret?: string;
  otpauthUri?: string;
}

export async function beginMfaSetupAction(
  _prev: SecurityFormState,
  formData: FormData
): Promise<SecurityFormState> {
  const user = await requireUser();
  const parsed = mfaSetupSchema.safeParse({ currentPassword: formData.get("currentPassword") });
  if (!parsed.success) return { error: "Enter your current password." };

  const full = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
  if (full.twoFactorEnabled) return { error: "Two-factor authentication is already enabled." };
  if (!(await verifyPassword(parsed.data.currentPassword, full.passwordHash))) {
    return { error: "Incorrect password." };
  }

  const secret = generateTotpSecret();
  await prisma.user.update({
    where: { id: user.id },
    data: { twoFactorSecret: encryptSecret(secret), twoFactorEnabled: false }
  });
  await writeAuditLog({ actorType: "user", actorId: user.id, action: "mfa.setup_started" });

  return {
    success: "Add this account to your authenticator app, then confirm a 6-digit code.",
    secret,
    otpauthUri: createTotpUri(secret, user.email)
  };
}

export async function confirmMfaSetupAction(
  _prev: SecurityFormState,
  formData: FormData
): Promise<SecurityFormState> {
  const user = await requireUser();
  const parsed = mfaConfirmSchema.safeParse({ code: formData.get("code") });
  if (!parsed.success) return { error: "Enter a valid 6-digit code." };

  const full = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
  if (!full.twoFactorSecret) return { error: "Start two-factor setup first." };
  if (!verifyTotp(decryptSecret(full.twoFactorSecret), parsed.data.code)) {
    return { error: "That authenticator code is incorrect or expired." };
  }

  await prisma.user.update({ where: { id: user.id }, data: { twoFactorEnabled: true } });
  await prisma.securityEvent.create({ data: { userId: user.id, eventType: "mfa.enabled" } });
  await writeAuditLog({ actorType: "user", actorId: user.id, action: "mfa.enabled" });
  revalidatePath("/dashboard/settings");
  return { success: "Two-factor authentication is enabled." };
}

export async function disableMfaAction(
  _prev: SecurityFormState,
  formData: FormData
): Promise<SecurityFormState> {
  const user = await requireUser();
  const parsed = mfaDisableSchema.safeParse({
    currentPassword: formData.get("currentPassword"),
    code: formData.get("code")
  });
  if (!parsed.success) return { error: "Enter your password and current 6-digit code." };

  const full = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
  if (!full.twoFactorEnabled || !full.twoFactorSecret) return { error: "Two-factor authentication is not enabled." };
  if (!(await verifyPassword(parsed.data.currentPassword, full.passwordHash))) return { error: "Incorrect password." };
  if (!verifyTotp(decryptSecret(full.twoFactorSecret), parsed.data.code)) return { error: "Incorrect or expired authenticator code." };

  await prisma.user.update({
    where: { id: user.id },
    data: { twoFactorEnabled: false, twoFactorSecret: null }
  });
  await prisma.securityEvent.create({ data: { userId: user.id, eventType: "mfa.disabled" } });
  await writeAuditLog({ actorType: "user", actorId: user.id, action: "mfa.disabled" });
  revalidatePath("/dashboard/settings");
  return { success: "Two-factor authentication is disabled." };
}
