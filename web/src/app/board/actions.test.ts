import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createSession } from "@/lib/auth";
import { getApplication, listCards, listStages } from "@/lib/board";
import { moveApplication, updateApplication } from "./actions";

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

describe("board access", () => {
  it.each([
    ["moveApplication", () => moveApplication(1, 2)],
    ["updateApplication", () => updateApplication(1, new FormData())],
    ["listStages", () => listStages()],
    ["listCards", () => listCards()],
    ["getApplication", () => getApplication(1)],
  ])("%s redirects without a session", async (_name, call) => {
    await expect(call()).rejects.toThrow("redirect /login");
    expect(getDb).not.toHaveBeenCalled();
  });

  it("rejects bad ids", async () => {
    token = createSession();
    await expect(moveApplication(0, 1)).rejects.toThrow("Invalid id");
    await expect(moveApplication(1, 1.5)).rejects.toThrow("Invalid id");
    await expect(updateApplication(-1, new FormData())).rejects.toThrow("Invalid id");
    await expect(getApplication(Number.NaN)).rejects.toThrow("Invalid id");
    expect(getDb).not.toHaveBeenCalled();
  });
});
