"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { hashPassword, verifyPassword } from "@/lib/password";
import {
  createUserSession,
  destroyUserSession,
  createMfaChallenge,
  getMfaChallengeUserId,
  clearMfaChallenge,
  destroyAllUserSessions,
  getCurrentUser
} from "@/lib/session";
import {
  registerSchema,
  loginSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  authTokenSchema,
  mfaCodeSchema
} from "@/lib/validation";
import { ensureWallet } from "@/lib/ledger";
import { writeAuditLog } from "@/lib/audit";
import { issueAuthToken, consumeAuthToken } from "@/lib/security/authTokens";
import { decryptSecret } from "@/lib/security/secretBox";
import { verifyTotp } from "@/lib/security/totp";
import { refreshUserActivation } from "@/lib/onboarding/activation";
import { getServerEnv } from "@/lib/config/env";
import { consumeRateLimit } from "@/lib/security/rateLimit";

export interface FormState {
  error?: string;
  success?: string;
  debugUrl?: string;
}

function requestMeta() {
  const h = headers();
  return {
    ipAddress: h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? h.get("x-real-ip") ?? undefined,
    userAgent: h.get("user-agent") ?? undefined
  };
}

async function recordSecurityEvent(userId: string, eventType: string, metadata?: Record<string, unknown>) {
  const meta = requestMeta();
  await prisma.securityEvent.create({
    data: {
      userId,
      eventType,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      metadata: metadata ? JSON.parse(JSON.stringify(metadata)) : undefined
    }
  });
}

function appUrl(path: string) {
  return new URL(path, getServerEnv().APP_URL).toString();
}

function safeNextPath(value: FormDataEntryValue | null) {
  if (typeof value !== "string") return null;
  const path = value.trim();
  if (!path.startsWith("/") || path.startsWith("//") || path.length > 512) return null;
  return path;
}

function requestRateKey(extra?: string) {
  const meta = requestMeta();
  return [meta.ipAddress ?? "unknown-ip", meta.userAgent?.slice(0, 120) ?? "unknown-agent", extra ?? ""].join("|");
}

async function authRateAllowed(scope: string, key: string, limit: number, windowSeconds: number) {
  return consumeRateLimit({ scope, key, limit, windowSeconds });
}

export async function registerAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = registerSchema.safeParse({
    fullName: formData.get("fullName"),
    email: formData.get("email"),
    phone: formData.get("phone") || undefined,
    password: formData.get("password"),
    accountType: formData.get("accountType"),
    countryCode: formData.get("countryCode"),
    businessName: formData.get("businessName") || undefined
  });
  if (!parsed.success) return { error: parsed.error.errors[0]?.message ?? "Invalid input" };

  const registrationRate = await authRateAllowed("auth.register", requestRateKey(), 5, 3600);
  if (!registrationRate.allowed) {
    return { error: "Too many account creation attempts. Please try again later." };
  }

  const data = parsed.data;
  const duplicate = await prisma.user.findFirst({
    where: { OR: [{ email: data.email }, ...(data.phone ? [{ phone: data.phone }] : [])] },
    select: { id: true }
  });
  if (duplicate) return { error: "An account with this email or phone already exists." };

  const passwordHash = await hashPassword(data.password);
  const user = await prisma.$transaction(async (tx) => {
    const created = await tx.user.create({
      data: {
        fullName: data.fullName,
        email: data.email,
        phone: data.phone,
        passwordHash,
        accountType: data.accountType,
        countryCode: data.countryCode,
        onboardingCompletedAt: new Date(),
        status: "PENDING_VERIFICATION"
      }
    });
    await ensureWallet(tx, created.id);

    if (data.accountType === "BUSINESS") {
      await tx.businessAccount.create({
        data: {
          userId: created.id,
          legalBusinessName: data.businessName!,
          registrationCountry: data.countryCode,
          kybStatus: "NOT_STARTED"
        }
      });
    }

    await writeAuditLog(
      { actorType: "user", actorId: created.id, action: "user.registered", targetType: "User", targetId: created.id },
      tx
    );
    return created;
  });

  const token = await issueAuthToken(user.id, "EMAIL_VERIFICATION", 60 * 24);
  await createUserSession(user.id);
  await recordSecurityEvent(user.id, "registration.completed");

  const env = getServerEnv().SAWAPAY_ENVIRONMENT;
  const verifyUrl = appUrl(`/verify-email?token=${encodeURIComponent(token)}`);
  redirect(env === "production" ? "/verify-email?sent=1" : `/verify-email?token=${encodeURIComponent(token)}`);
}

export async function loginAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const next = safeNextPath(formData.get("next"));
  const parsed = loginSchema.safeParse({ email: formData.get("email"), password: formData.get("password") });
  if (!parsed.success) return { error: "Enter a valid email and password." };

  const loginRate = await authRateAllowed(
    "auth.login",
    requestRateKey(parsed.data.email),
    10,
    15 * 60
  );
  if (!loginRate.allowed) {
    return { error: "Too many sign-in attempts. Please try again later." };
  }

  const user = await prisma.user.findUnique({ where: { email: parsed.data.email } });
  if (!user) return { error: "Incorrect email or password." };
  if (user.loginLockedUntil && user.loginLockedUntil > new Date()) {
    await recordSecurityEvent(user.id, "login.blocked_locked");
    return { error: "Too many sign-in attempts. Try again later or contact support." };
  }

  const ok = await verifyPassword(parsed.data.password, user.passwordHash);
  if (!ok) {
    const attempts = user.failedLoginAttempts + 1;
    await prisma.user.update({
      where: { id: user.id },
      data: {
        failedLoginAttempts: attempts,
        loginLockedUntil: attempts >= 5 ? new Date(Date.now() + 15 * 60_000) : null
      }
    });
    await recordSecurityEvent(user.id, "login.failed", { attempts });
    return { error: "Incorrect email or password." };
  }

  if (user.status === "SUSPENDED" || user.status === "CLOSED") {
    await recordSecurityEvent(user.id, "login.blocked_status", { status: user.status });
    return { error: "This account is not available. Contact support." };
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { failedLoginAttempts: 0, loginLockedUntil: null, lastLoginAt: new Date() }
  });

  if (user.twoFactorEnabled) {
    await createMfaChallenge(user.id);
    redirect(next ? "/login/mfa?next=" + encodeURIComponent(next) : "/login/mfa");
  }

  await createUserSession(user.id);
  await recordSecurityEvent(user.id, "login.success");
  await writeAuditLog({ actorType: "user", actorId: user.id, action: "login.success" });
  const business = await prisma.businessAccount.findUnique({ where: { userId: user.id } });
  redirect(next ?? (business ? "/business/dashboard" : "/dashboard"));
}

export async function mfaLoginAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const next = safeNextPath(formData.get("next"));
  const parsed = mfaCodeSchema.safeParse({ code: formData.get("code") });
  if (!parsed.success) return { error: parsed.error.errors[0]?.message ?? "Invalid code." };

  const userId = await getMfaChallengeUserId();
  if (!userId) return { error: "Your verification challenge expired. Sign in again." };
  const mfaRate = await authRateAllowed("auth.mfa", requestRateKey(userId), 10, 15 * 60);
  if (!mfaRate.allowed) {
    return { error: "Too many verification attempts. Please sign in again later." };
  }
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user?.twoFactorEnabled || !user.twoFactorSecret) return { error: "Two-factor authentication is not configured." };

  const valid = verifyTotp(decryptSecret(user.twoFactorSecret), parsed.data.code);
  if (!valid) {
    await recordSecurityEvent(user.id, "mfa.failed");
    return { error: "Incorrect or expired authenticator code." };
  }

  clearMfaChallenge();
  await createUserSession(user.id);
  await recordSecurityEvent(user.id, "mfa.success");
  const business = await prisma.businessAccount.findUnique({ where: { userId: user.id } });
  redirect(next ?? (business ? "/business/dashboard" : "/dashboard"));
}

export async function forgotPasswordAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = forgotPasswordSchema.safeParse({ email: formData.get("email") });
  if (!parsed.success) return { error: "Enter a valid email address." };

  const resetRate = await authRateAllowed(
    "auth.password_reset_request",
    requestRateKey(parsed.data.email),
    5,
    15 * 60
  );
  if (!resetRate.allowed) {
    return {
      success: "If an account exists for that email, a password-reset instruction has been created."
    };
  }

  const user = await prisma.user.findUnique({ where: { email: parsed.data.email } });
  let debugUrl: string | undefined;
  if (user) {
    const token = await issueAuthToken(user.id, "PASSWORD_RESET", 30);
    await recordSecurityEvent(user.id, "password_reset.requested");
    if (getServerEnv().SAWAPAY_ENVIRONMENT !== "production") {
      debugUrl = appUrl(`/reset-password?token=${encodeURIComponent(token)}`);
    }
  }

  return {
    success: "If an account exists for that email, a password-reset instruction has been created.",
    debugUrl
  };
}

export async function resetPasswordAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = resetPasswordSchema.safeParse({ token: formData.get("token"), password: formData.get("password") });
  if (!parsed.success) return { error: parsed.error.errors[0]?.message ?? "Invalid reset request." };

  const userId = await consumeAuthToken(parsed.data.token, "PASSWORD_RESET");
  if (!userId) return { error: "This password reset link is invalid or expired." };

  const passwordHash = await hashPassword(parsed.data.password);
  await prisma.user.update({
    where: { id: userId },
    data: {
      passwordHash,
      passwordChangedAt: new Date(),
      failedLoginAttempts: 0,
      loginLockedUntil: null
    }
  });
  await destroyAllUserSessions(userId);
  await recordSecurityEvent(userId, "password_reset.completed");
  await writeAuditLog({ actorType: "user", actorId: userId, action: "password.changed" });
  return { success: "Password changed. You can now sign in." };
}

export async function verifyEmailAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = authTokenSchema.safeParse({ token: formData.get("token") });
  if (!parsed.success) return { error: "Invalid verification link." };

  const userId = await consumeAuthToken(parsed.data.token, "EMAIL_VERIFICATION");
  if (!userId) return { error: "This verification link is invalid or expired." };

  await prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id: userId }, data: { emailVerifiedAt: new Date() } });
    await refreshUserActivation(tx, userId);
    await writeAuditLog({ actorType: "user", actorId: userId, action: "email.verified" }, tx);
  });
  return { success: "Email verified successfully." };
}

export async function logoutAction() {
  await destroyUserSession();
  redirect("/login");
}

export async function requireCurrentUserOrRedirect() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}
