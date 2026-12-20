import { afterEach, expect, it, vi } from "vitest";

import { createSession } from "./auth";
import { requireSession } from "./session";

const calls: string[] = [];
let token = "";
vi.mock("next/cache", () => ({ io: async () => void calls.push("io") }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => ({ value: token }) }) }));

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

// Next refuses a clock read during prerendering unless io() came first.
it("waits for io() before reading the clock", async () => {
  vi.stubEnv("APP_PASSWORD", "correct horse battery");
  vi.stubEnv("SESSION_SECRET", "s".repeat(32));
  token = createSession();
  const now = Date.now();
  vi.spyOn(Date, "now").mockImplementation(() => {
    calls.push("clock");
    return now;
  });
  await requireSession();
  expect(calls).toEqual(["io", "clock"]);
});
