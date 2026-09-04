"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/session";

export type SupportFormState = { error?: string; success?: string };

export async function createSupportTicketAction(_prev: SupportFormState, formData: FormData): Promise<SupportFormState> {
  const user = await requireUser();
  const category = String(formData.get("category") || "general").trim();
  const subject = String(formData.get("subject") || "").trim();
  const body = String(formData.get("body") || "").trim();
  if (subject.length < 4 || subject.length > 120) return { error: "Subject must be between 4 and 120 characters." };
  if (body.length < 10 || body.length > 3000) return { error: "Message must be between 10 and 3,000 characters." };
  const ticket = await prisma.supportTicket.create({ data: { userId: user.id, category, subject, messages: { create: { authorType: "user", authorId: user.id, body } } } });
  await prisma.auditLog.create({ data: { actorType: "user", actorId: user.id, action: "support.ticket.created", targetType: "SupportTicket", targetId: ticket.id } });
  revalidatePath("/dashboard/support");
  return { success: `Support ticket ${ticket.id.slice(-8).toUpperCase()} created.` };
}
