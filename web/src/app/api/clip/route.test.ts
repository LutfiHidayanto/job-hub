import { drizzle } from "drizzle-orm/neon-http";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { POST } from "./route";

const TOKEN = "t".repeat(32);
const getDb = vi.fn(() => {
  throw new Error("database reached");
});
vi.mock("@/db", () => ({ getDb: () => getDb() }));

beforeEach(() => {
  getDb.mockReset();
  getDb.mockImplementation(() => {
    throw new Error("database reached");
  });
  vi.stubEnv("EXTENSION_TOKEN", TOKEN);
});
afterEach(() => vi.unstubAllEnvs());

const job = { url: "https://id.jobstreet.com/job/1", title: "QA", company: "Acme", track: "id_private" };

function clip(body: unknown, authorization: string | null = `Bearer ${TOKEN}`) {
  return POST(
    new Request("http://localhost/api/clip", {
      method: "POST",
      headers: authorization ? { authorization } : {},
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
}

function mockDb(statements: { sql: string; params: unknown[] }[] = []) {
  const db = drizzle.mock();
  Object.assign(db, {
    batch: async (queries: { toSQL?: () => (typeof statements)[number]; getQuery?: () => (typeof statements)[number] }[]) => {
      statements.push(...queries.map((query) => (query.toSQL ?? query.getQuery)!.call(query)));
      return [[], [], [], [{ id: 7 }]];
    },
  });
  getDb.mockReturnValue(db as never);
  return statements;
}

describe("POST /api/clip", () => {
  it.each([
    ["no header", null],
    ["a wrong token", `Bearer ${"x".repeat(32)}`],
    ["a token without Bearer", TOKEN],
    ["a prefix of the token", `Bearer ${TOKEN.slice(0, 31)}`],
  ])("answers 401 to %s and never reaches the database", async (_name, header) => {
    const response = await clip(job, header);
    expect(response.status).toBe(401);
    expect(getDb).not.toHaveBeenCalled();
  });

  it("refuses everything when the configured token is missing or short", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    for (const configured of ["", "short"]) {
      vi.stubEnv("EXTENSION_TOKEN", configured);
      expect((await clip(job, `Bearer ${configured}`)).status).toBe(401);
    }
    expect(log).not.toHaveBeenCalledWith(expect.stringContaining("short\n"));
    expect(getDb).not.toHaveBeenCalled();
    log.mockRestore();
  });

  it.each([
    ["not JSON", "nope"],
    ["an array", []],
    ["a bad address", { ...job, url: "javascript:alert(1)" }],
    ["a bad track", { ...job, track: "other" }],
    ["no title", { ...job, title: " " }],
    ["a bad date", { ...job, deadline: "0027-01-01" }],
    ["a body that is too large", { ...job, description: "a".repeat(25_000) }],
  ])("answers 400 to %s without saving", async (_name, body) => {
    const response = await clip(body);
    expect(response.status).toBe(400);
    expect(getDb).not.toHaveBeenCalled();
  });

  it("saves the job as an application and returns its board path", async () => {
    const statements = mockDb();
    const response = await clip({ ...job, deadline: "2027-01-31", ignored: "x" });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ id: 7, path: "/board/7" });
    expect(statements[0].sql).toContain('on conflict ("dedupe_hash") do update');
    expect(statements[0].params).toEqual(expect.arrayContaining(["jobstreet", "QA", "Acme"]));
  });

  it("answers 500 with a JSON error when the database fails", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await clip(job);
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "Could not save" });
    log.mockRestore();
  });

  it("saves a clip twice through the same upsert, so a repeat adds no second row", async () => {
    const statements = mockDb();
    await clip(job);
    await clip(job);
    expect(statements).toHaveLength(8);
    // Same hash both times, and the insert resolves a clash instead of adding a row.
    expect(statements[0].params).toEqual(statements[4].params);
    expect(statements[0].sql).toContain("on conflict");
    expect(statements[2].sql).toContain("on conflict");
  });
});
