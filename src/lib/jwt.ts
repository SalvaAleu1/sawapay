import { SignJWT, jwtVerify } from "jose";

function getSecretKey(): Uint8Array {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("AUTH_SECRET must be set to a random value of at least 32 characters.");
  }
  return new TextEncoder().encode(secret);
}

export type SessionRole = "user" | "admin" | "mfa";

export interface SessionTokenPayload {
  sub: string;
  role: SessionRole;
  sid: string;
}

export async function signSessionToken(
  payload: SessionTokenPayload,
  expiresInSeconds: number
): Promise<string> {
  return new SignJWT({ role: payload.role, sid: payload.sid })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(payload.sub)
    .setIssuedAt()
    .setExpirationTime(Math.floor(Date.now() / 1000) + expiresInSeconds)
    .sign(getSecretKey());
}

export async function verifySessionToken(token: string): Promise<SessionTokenPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey());
    if (
      !payload.sub ||
      (payload.role !== "user" && payload.role !== "admin" && payload.role !== "mfa") ||
      typeof payload.sid !== "string" ||
      !payload.sid
    ) {
      return null;
    }
    return { sub: payload.sub, role: payload.role, sid: payload.sid };
  } catch {
    return null;
  }
}
