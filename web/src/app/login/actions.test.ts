import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SESSION_COOKIE, verifySession } from "@/lib/auth";
import { login } from "./actions";

const set = vi.fn();
vi.mock("next/headers", () => ({ cookies: async () => ({ set }) }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect ${url}`);
  },
}));

beforeEach(() => {
  set.mockClear();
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

  it("sets a signed httpOnly cookie and goes home", async () => {
    await expect(submit("correct horse battery")).rejects.toThrow("redirect /");
    const [name, token, options] = set.mock.calls[0];
    expect(name).toBe(SESSION_COOKIE);
    expect(verifySession(token)).toBe(true);
    expect(options).toMatchObject({ httpOnly: true, sameSite: "lax", path: "/" });
  });
});
