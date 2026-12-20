import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createSession } from "@/lib/auth";
import { listDocuments } from "@/lib/checklist";
import { addDocument, deleteDocument, updateDocument } from "./actions";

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

describe("document access", () => {
  it.each([
    ["addDocument", () => addDocument(new FormData())],
    ["updateDocument", () => updateDocument(1, new FormData())],
    ["deleteDocument", () => deleteDocument(1)],
    ["listDocuments", () => listDocuments()],
  ])("%s redirects without a session", async (_name, call) => {
    await expect(call()).rejects.toThrow("redirect /login");
    expect(getDb).not.toHaveBeenCalled();
  });

  it("rejects bad input", async () => {
    token = createSession();
    await expect(updateDocument(0, new FormData())).rejects.toThrow("Invalid id");
    await expect(deleteDocument(1.5)).rejects.toThrow("Invalid id");
    await expect(addDocument(new FormData())).rejects.toThrow("Invalid name");
    expect(getDb).not.toHaveBeenCalled();
  });
});
