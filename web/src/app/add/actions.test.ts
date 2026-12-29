import { drizzle } from "drizzle-orm/neon-http";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createSession } from "@/lib/auth";
import { addJob } from "./actions";

let token: string | undefined;
const getDb = vi.fn(() => {
  throw new Error("database reached");
});
vi.mock("@/db", () => ({ getDb: () => getDb() }));
vi.mock("next/cache", () => ({ io: async () => {} }));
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

function form(): FormData {
  const data = new FormData();
  data.set("url", "https://example.com/1");
  data.set("title", "QA");
  data.set("company", "Acme");
  data.set("track", "remote");
  return data;
}

describe("addJob", () => {
  it("redirects without a session", async () => {
    await expect(addJob(form())).rejects.toThrow("redirect /login");
    expect(getDb).not.toHaveBeenCalled();
  });

  it("upserts the job, starts in an open stage and opens the application", async () => {
    token = createSession();
    const db = drizzle.mock();
    let statements: { sql: string; params: unknown[] }[] = [];
    Object.assign(db, {
      batch: async (queries: { toSQL?: () => (typeof statements)[number]; getQuery?: () => (typeof statements)[number] }[]) => {
        statements = queries.map((query) => (query.toSQL ?? query.getQuery)!.call(query));
        return [[], [], [], [{ id: 7 }]];
      },
    });
    getDb.mockReturnValueOnce(db as never);
    await expect(addJob(form())).rejects.toThrow("redirect /board/7");
    expect(statements[0].sql).toContain('on conflict ("dedupe_hash") do update');
    // The recommender hears of it once, before the application exists.
    expect(statements[1].sql).toContain("'save'");
    expect(statements[1].sql).toContain("not exists");
    expect(statements[2].params).toEqual(expect.arrayContaining(["Rejected", "Ghosted"]));
    // An application that exists keeps its own deadline, or takes the new one.
    expect(statements[2].sql).toContain("coalesce");
  });
});
