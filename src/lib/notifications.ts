import "server-only";
import { prisma } from "@/lib/db";

const MAX_ATTEMPTS = 5;
const TIMEOUT_MS = 10_000;

function maskEmail(email: string) {
  const [name, domain] = email.split("@");
  if (!domain) return "***";
  return \`\${name.slice(0, 2)}***@\${domain}\`;
}
function emailConfigured() { return Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM); }

export async function createNotification(input: { userId: string; category: string; title: string; body: string; email?: boolean }) {
  const user = await prisma.user.findUnique({ where: { id: input.userId }, select: { email: true } });
  if (!user) throw new Error("Notification user not found.");
  return prisma.$transaction(async (tx) => {
    const notification = await tx.notification.create({ data: { userId: input.userId, category: input.category, title: input.title, body: input.body } });
    if (input.email) {
      const configured = emailConfigured();
      await tx.notificationDelivery.create({ data: { notificationId: notification.id, channel: "email", provider: "resend", destinationMasked: maskEmail(user.email), status: configured ? "PENDING" : "SKIPPED", lastError: configured ? null : "RESEND_API_KEY or EMAIL_FROM is not configured." } });
    }
    return notification;
  });
}

export async function deliverNotificationDelivery(deliveryId: string) {
  const delivery = await prisma.notificationDelivery.findUnique({ where: { id: deliveryId }, include: { notification: { include: { user: true } } } });
  if (!delivery) return { delivered: false, terminal: true };
  if (["DELIVERED","FAILED","SKIPPED"].includes(delivery.status)) return { delivered: delivery.status === "DELIVERED", terminal: true };
  if (!emailConfigured()) {
    await prisma.notificationDelivery.update({ where: { id: delivery.id }, data: { status: "SKIPPED", lastError: "RESEND_API_KEY or EMAIL_FROM is not configured." } });
    return { delivered: false, terminal: true };
  }
  const attempt = delivery.attempts + 1;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let succeeded=false, providerReference:string|null=null, errorMessage:string|null=null;
  try {
    const response = await fetch("https://api.resend.com/emails", { method:"POST", headers:{ authorization:\`Bearer \${process.env.RESEND_API_KEY}\`, "content-type":"application/json", "user-agent":"SawaPay-Notifications/1.0" }, body:JSON.stringify({ from:process.env.EMAIL_FROM, to:[delivery.notification.user.email], subject:delivery.notification.title, text:delivery.notification.body }), signal:controller.signal, redirect:"error" });
    const body=await response.text();
    if(response.ok){ succeeded=true; try { providerReference=(JSON.parse(body) as {id?:string}).id ?? null; } catch {} }
    else errorMessage=\`Resend HTTP \${response.status}: \${body.slice(0,400)}\`;
  } catch(error) { errorMessage=error instanceof Error ? error.message.slice(0,400) : "Notification delivery failed."; }
  finally { clearTimeout(timeout); }
  const terminal=succeeded || attempt>=MAX_ATTEMPTS;
  await prisma.notificationDelivery.update({ where:{id:delivery.id}, data:{ attempts:attempt, status:succeeded?"DELIVERED":terminal?"FAILED":"PENDING", providerReference, lastError:succeeded?null:errorMessage, deliveredAt:succeeded?new Date():null, nextAttemptAt:succeeded||terminal?null:new Date(Date.now()+attempt*5*60_000) } });
  return { delivered:succeeded, terminal };
}

export async function deliverPendingNotifications(limit=50) {
  const now=new Date();
  const deliveries=await prisma.notificationDelivery.findMany({ where:{ status:"PENDING", OR:[{nextAttemptAt:null},{nextAttemptAt:{lte:now}}] }, orderBy:{createdAt:"asc"}, take:Math.min(Math.max(limit,1),100) });
  const results=[]; for(const delivery of deliveries) results.push(await deliverNotificationDelivery(delivery.id)); return results;
}
