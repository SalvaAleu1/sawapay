import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { verifySessionToken } from "@/lib/jwt";

const PROTECTED_USER_PREFIXES = ["/dashboard", "/business/dashboard", "/developers/dashboard"];
const PROTECTED_ADMIN_PREFIX = "/admin";
const ADMIN_LOGIN_PATH = "/admin/login";

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (pathname.startsWith(PROTECTED_ADMIN_PREFIX) && pathname !== ADMIN_LOGIN_PATH) {
    const cookie = req.cookies.get("sawapay_admin_session");
    const payload = cookie ? await verifySessionToken(cookie.value) : null;
    if (!payload || payload.role !== "admin") {
      const url = req.nextUrl.clone();
      url.pathname = ADMIN_LOGIN_PATH;
      url.searchParams.set("next", pathname);
      return NextResponse.redirect(url);
    }
    return NextResponse.next();
  }

  if (PROTECTED_USER_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
    const cookie = req.cookies.get("sawapay_session");
    const payload = cookie ? await verifySessionToken(cookie.value) : null;
    if (!payload || payload.role !== "user") {
      const url = req.nextUrl.clone();
      url.pathname = "/login";
      url.searchParams.set("next", pathname);
      return NextResponse.redirect(url);
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/dashboard/:path*", "/business/dashboard/:path*", "/developers/dashboard/:path*", "/admin/:path*"]
};
