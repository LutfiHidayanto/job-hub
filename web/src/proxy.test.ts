import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createSession, SESSION_COOKIE } from "@/lib/auth";
import { config, proxy } from "./proxy";

beforeEach(() => {
  vi.stubEnv("APP_PASSWORD", "correct horse battery");
  vi.stubEnv("SESSION_SECRET", "s".repeat(32));
});
afterEach(() => vi.unstubAllEnvs());

function visit(cookie?: string) {
  const headers = cookie ? { cookie: `${SESSION_COOKIE}=${cookie}` } : undefined;
  return proxy(new NextRequest("http://localhost/tracker", { headers }));
}

describe("proxy", () => {
  it("redirects to the login page without a valid cookie", () => {
    for (const response of [visit(), visit("forged.cookie")]) {
      expect(response.status).toBe(307);
      expect(response.headers.get("location")).toBe("http://localhost/login");
    }
  });

  it("lets a signed-in request through", () => {
    expect(visit(createSession()).headers.get("location")).toBeNull();
  });

  it("guards every path except the login page and build assets", () => {
    const guarded = (url: string) => unstable_doesMiddlewareMatch({ config, url });
    for (const url of ["/", "/tracker", "/settings", "/login-x", "/login/x", "/api/x", "/favicon.icoabc", "/faviconxico", "/_next/imagexyz"]) {
      expect(guarded(url), url).toBe(true);
    }
    for (const url of ["/login", "/api/clip", "/api/clip/bulk", "/api/email", "/_next/static/a.js", "/_next/image", "/favicon.ico"]) {
      expect(guarded(url), url).toBe(false);
    }
    // Only the token routes themselves skip the proxy.
    for (const url of ["/api/clip/x", "/api/clipx", "/api/clip/", "/api/clip/bulk/x", "/api/clip/bulkx", "/api/email/x", "/api/emailx"]) {
      expect(guarded(url), url).toBe(true);
    }
  });
});
