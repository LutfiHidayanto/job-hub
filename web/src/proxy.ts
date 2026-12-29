import { NextResponse, type NextRequest } from "next/server";

import { SESSION_COOKIE, verifySession } from "@/lib/auth";

export function proxy(request: NextRequest) {
  if (verifySession(request.cookies.get(SESSION_COOKIE)?.value)) {
    return NextResponse.next();
  }
  return NextResponse.redirect(new URL("/login", request.url));
}

export const config = {
  // /api/clip and /api/email check their own bearer tokens: their callers have no session cookie.
  matcher: ["/((?!login$|api/clip(?:/bulk)?$|api/email$|_next/static/|_next/image$|favicon\\.ico$).*)"],
};
