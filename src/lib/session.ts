import "server-only";
import { cookies, headers } from "next/headers";
import crypto from "node:crypto";
import { prisma } from "@/lib/db";
import { signSessionToken, verifySessionToken } from "@/lib/jwt";

const USER_COOKIE = "sawapay_session";
const ADMIN_COOKIE = "sawapay_admin_session";
const MFA_COOKIE = "sawapay_mfa_challenge";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7;
const MFA_TTL_SECONDS = 60 * 5;

function hashToken(raw: string): string {
  return crypto.createHash("sha256").update(raw).digest("hex");
}

async function requestMetadata() {
  const hdrs = await headers();
  return {
    userAgent: hdrs.get("user-agent") ?? undefined,
    ipAddress: hdrs.get("x-forwarded-for")?.split(",")[0]?.trim() ?? hdrs.get("x-real-ip") ?? undefined
  };
}

export async function createUserSession(userId: string) {
  const rawSessionId = crypto.randomUUID();
  const meta = await requestMetadata();
  const session = await prisma.session.create({
    data: {
      userId,
      tokenHash: hashToken(rawSessionId),
      userAgent: meta.userAgent,
      ipAddress: meta.ipAddress,
      expiresAt: new Date(Date.now() + SESSION_TTL_SECONDS * 1000)
    }
  });

  const jwt = await signSessionToken({ sub: userId, role: "user", sid: rawSessionId }, SESSION_TTL_SECONDS);
  const cookieStore = await cookies();
  cookieStore.set(USER_COOKIE, jwt, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_SECONDS
  });
  return session;
}

export async function destroyUserSession() {
  const cookieStore = await cookies();
  const cookie = cookieStore.get(USER_COOKIE);
  if (cookie) {
    const payload = await verifySessionToken(cookie.value);
    if (payload?.role === "user") {
      await prisma.session.deleteMany({ where: { tokenHash: hashToken(payload.sid) } }).catch(() => undefined);
    }
  }
  cookieStore.delete(USER_COOKIE);
}

export async function destroyAllUserSessions(userId: string) {
  await prisma.session.deleteMany({ where: { userId } });
  const cookieStore = await cookies();
  cookieStore.delete(USER_COOKIE);
}

export async function getCurrentUser() {
  const cookieStore = await cookies();
  const cookie = cookieStore.get(USER_COOKIE);
  if (!cookie) return null;

  const payload = await verifySessionToken(cookie.value);
  if (!payload || payload.role !== "user") return null;

  const session = await prisma.session.findUnique({
    where: { tokenHash: hashToken(payload.sid) },
    include: { user: true }
  });

  if (!session || session.userId !== payload.sub || session.expiresAt < new Date()) return null;
  if (session.user.status === "SUSPENDED" || session.user.status === "CLOSED") return null;
  return session.user;
}

export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) throw new Error("UNAUTHENTICATED");
  return user;
}

export async function createMfaChallenge(userId: string) {
  const jwt = await signSessionToken({ sub: userId, role: "mfa", sid: crypto.randomUUID() }, MFA_TTL_SECONDS);
  const cookieStore = await cookies();
  cookieStore.set(MFA_COOKIE, jwt, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/login/mfa",
    maxAge: MFA_TTL_SECONDS
  });
}

export async function getMfaChallengeUserId(): Promise<string | null> {
  const cookieStore = await cookies();
  const cookie = cookieStore.get(MFA_COOKIE);
  if (!cookie) return null;
  const payload = await verifySessionToken(cookie.value);
  return payload?.role === "mfa" ? payload.sub : null;
}

export async function clearMfaChallenge() {
  const cookieStore = await cookies();
  cookieStore.delete(MFA_COOKIE);
}

export async function createAdminSession(adminId: string) {
  const jwt = await signSessionToken(
    { sub: adminId, role: "admin", sid: crypto.randomUUID() },
    60 * 60 * 8
  );
  const cookieStore = await cookies();
  cookieStore.set(ADMIN_COOKIE, jwt, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 8
  });
}

export async function destroyAdminSession() {
  const cookieStore = await cookies();
  cookieStore.delete(ADMIN_COOKIE);
}

export async function getCurrentAdmin() {
  const cookieStore = await cookies();
  const cookie = cookieStore.get(ADMIN_COOKIE);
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
