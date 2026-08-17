"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { createApplicationSchema, createWebhookSchema } from "@/lib/validation";
import { generateApiKey } from "@/lib/apiKeys";
import { writeAuditLog } from "@/lib/audit";
import crypto from "node:crypto";

export interface FormState {
  error?: string;
  success?: string;
  generatedSecret?: string;
}

async function ensureDeveloper(userId: string) {
  return prisma.developer.upsert({
    where: { userId },
    update: {},
    create: { userId }
  });
}

export async function createApplicationAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = createApplicationSchema.safeParse({ name: formData.get("name") });
  if (!parsed.success) return { error: parsed.error.errors[0]?.message ?? "Invalid input" };

  const developer = await ensureDeveloper(user.id);
  await prisma.application.create({ data: { developerId: developer.id, name: parsed.data.name } });
  await writeAuditLog({ actorType: "user", actorId: user.id, action: "application.created" });

  revalidatePath("/developers/dashboard");
  return { success: "Application created." };
}

export async function generateApiKeyAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const applicationId = String(formData.get("applicationId"));
  const environment = formData.get("environment") === "PRODUCTION" ? "PRODUCTION" : "SANDBOX";

  const app = await prisma.application.findUnique({ where: { id: applicationId }, include: { developer: true } });
  if (!app || app.developer.userId !== user.id) return { error: "Application not found." };

  const { fullSecret } = await generateApiKey(app.id, environment);
  await writeAuditLog({ actorType: "user", actorId: user.id, action: "api_key.created", targetType: "Application", targetId: app.id });

  revalidatePath(`/developers/dashboard/applications/${app.id}`);
  return { success: "API key generated. Copy it now — it will not be shown again.", generatedSecret: fullSecret };
}

export async function createWebhookAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = createWebhookSchema.safeParse({
    applicationId: formData.get("applicationId"),
    url: formData.get("url")
  });
  if (!parsed.success) return { error: parsed.error.errors[0]?.message ?? "Invalid input" };

  const app = await prisma.application.findUnique({ where: { id: parsed.data.applicationId }, include: { developer: true } });
  if (!app || app.developer.userId !== user.id) return { error: "Application not found." };

  const signingSecret = `whsec_${crypto.randomBytes(24).toString("base64url")}`;
  await prisma.webhookEndpoint.create({
    data: { applicationId: app.id, url: parsed.data.url, signingSecret }
  });

  await writeAuditLog({ actorType: "user", actorId: user.id, action: "webhook.created", targetType: "Application", targetId: app.id });
  revalidatePath(`/developers/dashboard/applications/${app.id}`);
  return { success: `Webhook added. Signing secret: ${signingSecret} (store this securely).` };
}
