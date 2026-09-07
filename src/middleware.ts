import { NextResponse } from "next/server";
import type { NextRequest, NextResponse as NextResponseType } from "next/server";
import { verifySessionToken } from "@/lib/jwt";
import { sawapaySecurityHeaders } from "@/lib/security/headers";

const PROTECTED_USER_PREFIXES = ["/dashboard", "/business/dashboard", "/developers/dashboard"];
const PROTECTED_ADMIN_PREFIX = "/admin";
const ADMIN_LOGIN_PATH = "/admin/login";

function applyRuntimeHeaders(response: NextResponseType, requestId: string) {
  response.headers.set("x-sawapay-request-id", requestId);
  for (const [name, value] of Object.entries(
    sawapaySecurityHeaders(process.env.SAWAPAY_ENVIRONMENT === "production")
  )) {
    response.headers.set(name, value);
  }
  return response;
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const requestId = crypto.randomUUID();
  const forwardedHeaders = new Headers(req.headers);
  forwardedHeaders.set("x-sawapay-request-id", requestId);

  const next = () => applyRuntimeHeaders(
    NextResponse.next({ request: { headers: forwardedHeaders } }),
    requestId
  );

  if (pathname.startsWith(PROTECTED_ADMIN_PREFIX) && pathname !== ADMIN_LOGIN_PATH) {
    const cookie = req.cookies.get("sawapay_admin_session");
    const payload = cookie ? await verifySessionToken(cookie.value) : null;
    if (!payload || payload.role !== "admin") {
      const url = req.nextUrl.clone();
      url.pathname = ADMIN_LOGIN_PATH;
      url.searchParams.set("next", pathname);
      return applyRuntimeHeaders(NextResponse.redirect(url), requestId);
    }
    return next();
  }

  if (PROTECTED_USER_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
    const cookie = req.cookies.get("sawapay_session");
    const payload = cookie ? await verifySessionToken(cookie.value) : null;
    if (!payload || payload.role !== "user") {
      const url = req.nextUrl.clone();
      url.pathname = "/login";
      url.searchParams.set("next", pathname);
      return applyRuntimeHeaders(NextResponse.redirect(url), requestId);
    }
  }

  return next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"]
};
