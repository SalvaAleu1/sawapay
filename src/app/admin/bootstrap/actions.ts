"use server";

import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { hashPassword } from "@/lib/password";

export async function bootstrapAdminAction(formData: FormData) {
  const configuredSecret = process.env.ADMIN_BOOTSTRAP_SECRET;
  const submittedSecret = String(formData.get("bootstrapSecret") ?? "");
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const fullName = String(formData.get("fullName") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const confirmPassword = String(formData.get("confirmPassword") ?? "");

  if (!configuredSecret || configuredSecret.length < 32) redirect("/admin/bootstrap?error=disabled");
  if (!submittedSecret || submittedSecret !== configuredSecret) redirect("/admin/bootstrap?error=secret");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || fullName.length < 2 || fullName.length > 120) {
    redirect("/admin/bootstrap?error=details");
  }
  if (password.length < 14 || password.length > 128 || password !== confirmPassword) {
    redirect("/admin/bootstrap?error=password");
  }

  const passwordHash = await hashPassword(password);
  await prisma.adminUser.upsert({
    where: { email },
    update: { passwordHash, fullName, role: "SUPER_ADMIN", isActive: true },
    create: { email, passwordHash, fullName, role: "SUPER_ADMIN", isActive: true }
  });

  redirect("/admin/login?bootstrap=success");
}
