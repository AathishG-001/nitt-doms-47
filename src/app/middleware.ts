// src/middleware.ts
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

export function middleware(req: NextRequest) {
  const user = req.cookies.get("firebase:authUser"); // optional if you plan to sync cookie-based auth

  const { pathname } = req.nextUrl;

  // Protect all routes except /auth
  if (!user && !pathname.startsWith("/auth")) {
    return NextResponse.redirect(new URL("/auth", req.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next|api|auth|favicon.ico).*)"],
};
