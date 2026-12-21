import { drizzle } from "drizzle-orm/neon-http";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createSession } from "@/lib/auth";
import { POST } from "./route";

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

const open = (body: unknown) =>
  POST(new Request("http://localhost/api/events", { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body) }));

describe("POST /api/events", () => {
  it("redirects without a session and never reaches the database", async () => {
    await expect(open({ jobId: 1 })).rejects.toThrow("redirect /login");
    expect(getDb).not.toHaveBeenCalled();
  });

  it.each([{ jobId: 0 }, { jobId: 1.5 }, { jobId: "1" }, {}, "not json", "[]"])("answers 400 to %j", async (body) => {
    token = createSession();
    expect((await open(body)).status).toBe(400);
    expect(getDb).not.toHaveBeenCalled();
  });

  it("records an open event for the job", async () => {
    token = createSession();
    const db = drizzle.mock();
    const statements: { sql: string; params: unknown[] }[] = [];
    Object.assign(db, {
      insert: (table: unknown) => {
        const query = drizzle.mock().insert(table as never);
        const values = query.values.bind(query);
        query.values = ((v: never) => {
          const built = values(v);
          Object.assign(built, { then: (resolve: (v: unknown) => void) => { statements.push(built.toSQL()); resolve([]); } });
          return built;
        }) as never;
        return query;
      },
    });
    getDb.mockReturnValueOnce(db as never);
    const response = await open({ jobId: 9 });
    expect(response.status).toBe(204);
    expect(statements[0].sql).toContain('insert into "job_events"');
    expect(statements[0].params).toEqual(expect.arrayContaining([9, "open"]));
  });
});
