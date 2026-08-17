import { SignJWT, jwtVerify } from "jose";

function getSecretKey(): Uint8Array {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error(
      "AUTH_SECRET is not set (or too short). Set a long random value in your environment."
    );
  }
  return new TextEncoder().encode(secret);
}

export interface SessionTokenPayload {
  sub: string; // user id or admin id
  role: "user" | "admin";
  sid: string; // session record id, for revocation checks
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

export async function verifySessionToken(
  token: string
): Promise<SessionTokenPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey());
    if (!payload.sub || (payload.role !== "user" && payload.role !== "admin")) {
      return null;
    }
    return {
      sub: payload.sub,
      role: payload.role as "user" | "admin",
      sid: (payload.sid as string) ?? ""
    };
  } catch {
    return null;
  }
}
