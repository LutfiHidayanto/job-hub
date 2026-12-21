import { NextResponse, type NextRequest } from "next/server";

import { SESSION_COOKIE, verifySession } from "@/lib/auth";

export function proxy(request: NextRequest) {
  if (verifySession(request.cookies.get(SESSION_COOKIE)?.value)) {
    return NextResponse.next();
  }
  return NextResponse.redirect(new URL("/login", request.url));
}

export const config = {
  // /api/clip checks its own bearer token: the extension has no session cookie.
  matcher: ["/((?!login$|api/clip(?:/bulk)?$|_next/static/|_next/image$|favicon\\.ico$).*)"],
};
