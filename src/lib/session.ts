import "server-only";
import { cookies, headers } from "next/headers";
import crypto from "node:crypto";
import { prisma } from "@/lib/db";
import { signSessionToken, verifySessionToken } from "@/lib/jwt";

const USER_COOKIE = "sawapay_session";
const ADMIN_COOKIE = "sawapay_admin_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

function hashToken(raw: string): string {
  return crypto.createHash("sha256").update(raw).digest("hex");
}

// ---------------------------------------------------------------
// User sessions (DB-backed, revocable — supports "sign out this
// device" and admin-forced logout)
// ---------------------------------------------------------------

export async function createUserSession(userId: string) {
  const rawSessionId = crypto.randomUUID();
  const hdrs = headers();
  const session = await prisma.session.create({
    data: {
      userId,
      tokenHash: hashToken(rawSessionId),
      userAgent: hdrs.get("user-agent") ?? undefined,
      ipAddress: hdrs.get("x-forwarded-for") ?? undefined,
      expiresAt: new Date(Date.now() + SESSION_TTL_SECONDS * 1000)
    }
  });

  const jwt = await signSessionToken(
    { sub: userId, role: "user", sid: rawSessionId },
    SESSION_TTL_SECONDS
  );

  cookies().set(USER_COOKIE, jwt, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_SECONDS
  });

  return session;
}

export async function destroyUserSession() {
  const cookie = cookies().get(USER_COOKIE);
  if (cookie) {
    const payload = await verifySessionToken(cookie.value);
    if (payload?.sid) {
      await prisma.session
        .deleteMany({ where: { tokenHash: hashToken(payload.sid) } })
        .catch(() => undefined);
    }
  }
  cookies().delete(USER_COOKIE);
}

export async function getCurrentUser() {
  const cookie = cookies().get(USER_COOKIE);
  if (!cookie) return null;

  const payload = await verifySessionToken(cookie.value);
  if (!payload || payload.role !== "user") return null;

  const session = await prisma.session.findUnique({
    where: { tokenHash: hashToken(payload.sid) },
    include: { user: true }
  });

  if (!session || session.expiresAt < new Date()) return null;
  if (session.user.status === "SUSPENDED" || session.user.status === "CLOSED") {
    return null;
  }

  return session.user;
}

export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) {
    throw new Error("UNAUTHENTICATED");
  }
  return user;
}

// ---------------------------------------------------------------
// Admin sessions (stateless JWT — short-lived, separate cookie so
// an admin and a regular user session can coexist in the browser)
// ---------------------------------------------------------------

export async function createAdminSession(adminId: string) {
  const jwt = await signSessionToken(
    { sub: adminId, role: "admin", sid: crypto.randomUUID() },
    60 * 60 * 8 // 8 hours
  );
  cookies().set(ADMIN_COOKIE, jwt, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 8
  });
}

export async function destroyAdminSession() {
  cookies().delete(ADMIN_COOKIE);
}

export async function getCurrentAdmin() {
  const cookie = cookies().get(ADMIN_COOKIE);
  if (!cookie) return null;
  const payload = await verifySessionToken(cookie.value);
  if (!payload || payload.role !== "admin") return null;

  const admin = await prisma.adminUser.findUnique({ where: { id: payload.sub } });
  if (!admin || !admin.isActive) return null;
  return admin;
}

export async function requireAdmin(roles?: Array<"SUPER_ADMIN" | "SUPPORT_ADMIN" | "COMPLIANCE_ADMIN">) {
  const admin = await getCurrentAdmin();
  if (!admin) throw new Error("UNAUTHENTICATED");
  if (roles && !roles.includes(admin.role)) throw new Error("FORBIDDEN");
  return admin;
}
