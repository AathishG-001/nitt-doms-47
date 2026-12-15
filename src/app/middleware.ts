// src/middleware.ts
//
// IMPORTANT: This runs on the Edge runtime, which cannot verify a Firebase
// session cookie's signature (no access to the crypto APIs Admin SDK needs).
// This middleware only checks whether a session cookie is PRESENT, purely to
// bounce obviously-logged-out users before a page even loads. It is a UX
// optimization, not a security control.
//
// The actual authorization check happens in src/lib/serverSession.ts,
// called from each protected layout/page (Server Components run in the
// Node.js runtime and CAN verify the cookie properly). Firestore rules are
// the final backstop underneath both of these.

import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const PUBLIC_PATHS = ["/login", "/auth", "/forgot-password"];

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  const isPublic = PUBLIC_PATHS.some((p) => pathname.startsWith(p));
  const hasSessionCookie = req.cookies.has("session");

  if (!isPublic && !hasSessionCookie) {
    return NextResponse.redirect(new URL("/login", req.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next|api|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|webp)$).*)"],
};