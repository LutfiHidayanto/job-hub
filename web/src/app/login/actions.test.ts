import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SESSION_COOKIE, verifySession } from "@/lib/auth";
import { login, logout } from "./actions";

const set = vi.fn();
const remove = vi.fn();
vi.mock("next/headers", () => ({
  cookies: async () => ({ set, delete: remove }),
  headers: async () => new Headers({ "x-forwarded-for": "203.0.113.7" }),
}));

const recordAttempt = vi.fn();
const clearAttempts = vi.fn();
vi.mock("@/lib/login-limit", () => ({
  clientKey: () => "client",
  recordAttempt: () => recordAttempt(),
  clearAttempts: () => clearAttempts(),
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect ${url}`);
  },
}));

beforeEach(() => {
  set.mockClear();
  remove.mockClear();
  clearAttempts.mockClear();
  recordAttempt.mockReset().mockResolvedValue(true);
  vi.stubEnv("APP_PASSWORD", "correct horse battery");
  vi.stubEnv("SESSION_SECRET", "s".repeat(32));
});
afterEach(() => vi.unstubAllEnvs());

function submit(password: string) {
  const form = new FormData();
  form.set("password", password);
  return login(undefined, form);
}

describe("login", () => {
  it("refuses a wrong password without setting a cookie", async () => {
    expect(await submit("wrong")).toBe("Wrong password.");
    expect(set).not.toHaveBeenCalled();
  });

  it("refuses even the right password after too many attempts", async () => {
    recordAttempt.mockResolvedValue(false);
    expect(await submit("correct horse battery")).toContain("Too many attempts");
    expect(set).not.toHaveBeenCalled();
  });

  it("says so, and stays signed out, when the database fails", async () => {
    vi.spyOn(console, "error").mockImplementationOnce(() => {});
    recordAttempt.mockRejectedValue(new Error("down"));
    expect(await submit("correct horse battery")).toContain("unavailable");
    expect(set).not.toHaveBeenCalled();
  });

  it("forgets the attempts once signed in", async () => {
    await expect(submit("correct horse battery")).rejects.toThrow("redirect /");
    expect(clearAttempts).toHaveBeenCalled();
  });

  it("sets a signed httpOnly cookie and goes home", async () => {
    await expect(submit("correct horse battery")).rejects.toThrow("redirect /");
    const [name, token, options] = set.mock.calls[0];
    expect(name).toBe(SESSION_COOKIE);
    expect(verifySession(token)).toBe(true);
    expect(options).toMatchObject({ httpOnly: true, sameSite: "lax", path: "/" });
  });
});

describe("logout", () => {
  it("removes the cookie and goes to the login page", async () => {
    await expect(logout()).rejects.toThrow("redirect /login");
    expect(remove).toHaveBeenCalledWith(SESSION_COOKIE);
  });
});
