"use server";

import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { hashPassword, verifyPassword } from "@/lib/password";
import { createUserSession, destroyUserSession, getCurrentUser } from "@/lib/session";
import { registerSchema, loginSchema } from "@/lib/validation";
import { generatePersonalAccountNumber, generateMerchantCode } from "@/lib/accountNumber";
import { ensureWallet } from "@/lib/ledger";
import { writeAuditLog } from "@/lib/audit";

export interface FormState {
  error?: string;
}

export async function registerAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = registerSchema.safeParse({
    fullName: formData.get("fullName"),
    email: formData.get("email"),
    phone: formData.get("phone") || undefined,
    password: formData.get("password"),
    accountType: formData.get("accountType")
  });

  if (!parsed.success) {
    return { error: parsed.error.errors[0]?.message ?? "Invalid input" };
  }
  const data = parsed.data;

  const existing = await prisma.user.findUnique({ where: { email: data.email } });
  if (existing) {
    return { error: "An account with this email already exists." };
  }

  const passwordHash = await hashPassword(data.password);

  const user = await prisma.$transaction(async (tx) => {
    const created = await tx.user.create({
      data: {
        fullName: data.fullName,
        email: data.email,
        phone: data.phone,
        passwordHash,
        accountType: data.accountType,
        status: "PENDING_VERIFICATION"
      }
    });

    await ensureWallet(tx, created.id);

    if (data.accountType === "PERSONAL") {
      const accountNumber = await generatePersonalAccountNumber(tx);
      await tx.personalAccount.create({ data: { userId: created.id, accountNumber } });
    } else {
      const merchantCode = await generateMerchantCode(tx);
      await tx.businessAccount.create({
        data: {
          userId: created.id,
          merchantCode,
          legalBusinessName: data.fullName
        }
      });
    }

    await writeAuditLog(
      { actorType: "user", actorId: created.id, action: "user.registered", targetType: "User", targetId: created.id },
      tx
    );

    return created;
  });

  await createUserSession(user.id);
  redirect(data.accountType === "BUSINESS" ? "/business/dashboard" : "/dashboard");
}

export async function loginAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password")
  });
  if (!parsed.success) {
    return { error: "Enter a valid email and password." };
  }

  const user = await prisma.user.findUnique({ where: { email: parsed.data.email } });
  if (!user) return { error: "Incorrect email or password." };

  const ok = await verifyPassword(parsed.data.password, user.passwordHash);
  if (!ok) {
    await writeAuditLog({ actorType: "user", actorId: user.id, action: "login.failed" });
    return { error: "Incorrect email or password." };
  }

  if (user.status === "SUSPENDED" || user.status === "CLOSED") {
    return { error: "This account is not available. Contact support." };
  }

  await createUserSession(user.id);
  await writeAuditLog({ actorType: "user", actorId: user.id, action: "login.success" });

  const business = await prisma.businessAccount.findUnique({ where: { userId: user.id } });
  redirect(business ? "/business/dashboard" : "/dashboard");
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
