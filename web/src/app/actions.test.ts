import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createSession } from "@/lib/auth";
import { listJobs } from "@/lib/jobs";
import { parseFilters } from "@/lib/feed";
import { dismissJob, saveJob } from "./actions";

let token: string | undefined;
const getDb = vi.fn(() => {
  throw new Error("database reached");
});
vi.mock("@/db", () => ({ getDb: () => getDb() }));
vi.mock("next/cache", () => ({ io: async () => {}, refresh: vi.fn() }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => (token ? { value: token } : undefined) }),
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect ${url}`);
  },
}));

beforeEach(() => {
  token = undefined;
  getDb.mockClear();
  vi.stubEnv("APP_PASSWORD", "correct horse battery");
  vi.stubEnv("SESSION_SECRET", "s".repeat(32));
});
afterEach(() => vi.unstubAllEnvs());

describe("feed access", () => {
  it.each([
    ["saveJob", () => saveJob(1)],
    ["dismissJob", () => dismissJob(1)],
    ["listJobs", () => listJobs(parseFilters({}))],
  ])("%s redirects without a session", async (_name, call) => {
    await expect(call()).rejects.toThrow("redirect /login");
    expect(getDb).not.toHaveBeenCalled();
  });

  it.each([0, -1, 1.5, Number.NaN, "1" as unknown as number])("rejects job id %s", async (id) => {
    token = createSession();
    await expect(saveJob(id)).rejects.toThrow("Invalid job id");
    await expect(dismissJob(id)).rejects.toThrow("Invalid job id");
    expect(getDb).not.toHaveBeenCalled();
  });
});
