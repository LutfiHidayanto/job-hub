import { drizzle } from "drizzle-orm/neon-http";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { POST } from "./route";

const TOKEN = "t".repeat(32);
const getDb = vi.fn();
vi.mock("@/db", () => ({ getDb: () => getDb() }));

beforeEach(() => {
  getDb.mockReset();
  getDb.mockImplementation(() => {
    throw new Error("database reached");
  });
  vi.stubEnv("EXTENSION_TOKEN", TOKEN);
});
afterEach(() => vi.unstubAllEnvs());

const item = (n: number) => ({ url: `https://id.jobstreet.com/job/${n}`, title: `Dev ${n}`, company: "Acme", location: "Jakarta" });

function bulk(body: unknown, authorization: string | null = `Bearer ${TOKEN}`) {
  return POST(
    new Request("http://localhost/api/clip/bulk", {
      method: "POST",
      headers: authorization ? { authorization } : {},
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
}

/** A database that records the insert and says how many rows it really added. */
function mockDb(added: number) {
  const seen: { sql: string; params: unknown[] }[] = [];
  const db = drizzle.mock();
  const insert = db.insert.bind(db);
  Object.assign(db, {
    insert: (table: never) => {
      const builder = insert(table) as unknown as { values: (v: never) => unknown };
      const values = builder.values.bind(builder);
      builder.values = ((v: never) => {
        const query = values(v) as { onConflictDoNothing: (c: never) => { returning: (r: never) => { toSQL: () => (typeof seen)[number] } } };
        const chain = query.onConflictDoNothing.bind(query);
        query.onConflictDoNothing = ((c: never) => {
          const next = chain(c);
          const returning = next.returning.bind(next);
          next.returning = ((r: never) => {
            const final = returning(r);
            seen.push(final.toSQL());
            return Promise.resolve(Array.from({ length: added }, (_, i) => ({ id: i + 1 })));
          }) as never;
          return next;
        }) as never;
        return query;
      }) as never;
      return builder;
    },
  });
  getDb.mockReturnValue(db);
  return seen;
}

describe("POST /api/clip/bulk", () => {
  it.each([
    ["no header", null],
    ["a wrong token", `Bearer ${"x".repeat(32)}`],
  ])("answers 401 to %s and never reaches the database", async (_name, header) => {
    expect((await bulk({ jobs: [item(1)] }, header)).status).toBe(401);
    expect(getDb).not.toHaveBeenCalled();
  });

  it("refuses everything when the configured token is short", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubEnv("EXTENSION_TOKEN", "short");
    expect((await bulk({ jobs: [item(1)] }, "Bearer short")).status).toBe(401);
    expect(getDb).not.toHaveBeenCalled();
  });

  it.each([
    ["not JSON", "nope"],
    ["no jobs list", {}],
    ["an empty list", { jobs: [] }],
    ["more than 100 jobs", { jobs: Array.from({ length: 101 }, (_, i) => item(i)) }],
    ["a body that is too large", { jobs: [{ ...item(1), title: "a".repeat(120_000) }] }],
  ])("answers 400 to %s without saving", async (_name, body) => {
    expect((await bulk(body)).status).toBe(400);
    expect(getDb).not.toHaveBeenCalled();
  });

  it("takes exactly 100 jobs", async () => {
    mockDb(100);
    const response = await bulk({ jobs: Array.from({ length: 100 }, (_, i) => item(i)) });
    expect(await response.json()).toEqual({ received: 100, skipped: 0, added: 100 });
  });

  it("adds new jobs to the Feed, skips bad ones and reports how many were really new", async () => {
    const seen = mockDb(1);
    const response = await bulk({ jobs: [item(1), item(2), { ...item(3), url: "javascript:x" }, "junk", { ...item(5), title: " " }] });
    expect(await response.json()).toEqual({ received: 5, skipped: 3, added: 1 });
    expect(seen).toHaveLength(1);
    // Never overwrites a job that is already there, whatever its status.
    expect(seen[0].sql).toContain('on conflict ("dedupe_hash") do nothing');
    expect(seen[0].params).toEqual(expect.arrayContaining(["jobstreet", "id_private", "new", "Dev 1", "Dev 2"]));
  });

  it("does not touch the database when every job is unreadable", async () => {
    expect(await (await bulk({ jobs: [{ url: "nope" }] })).json()).toEqual({ received: 1, skipped: 1, added: 0 });
    expect(getDb).not.toHaveBeenCalled();
  });

  it("answers 500 with a JSON error when the database fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await bulk({ jobs: [item(1)] });
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "Could not save" });
  });
});
