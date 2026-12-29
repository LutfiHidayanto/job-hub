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
function mockDb(added: number, updated = 0, prefs = { includeKeywords: [""], excludeKeywords: [""] }) {
  const seen: { sql: string; params: unknown[] }[] = [];
  const db = drizzle.mock();
  const insert = db.insert.bind(db);
  Object.assign(db, {
    select: () => ({ from: () => ({ limit: async () => [prefs] }) }),
    insert: (table: never) => {
      const builder = insert(table) as unknown as { values: (v: never) => unknown };
      const values = builder.values.bind(builder);
      builder.values = ((v: never) => {
        const query = values(v) as { onConflictDoUpdate: (c: never) => { returning: (r: never) => { toSQL: () => (typeof seen)[number] } } };
        const chain = query.onConflictDoUpdate.bind(query);
        query.onConflictDoUpdate = ((c: never) => {
          const next = chain(c);
          const returning = next.returning.bind(next);
          next.returning = ((r: never) => {
            const final = returning(r);
            seen.push(final.toSQL());
            return Promise.resolve([...Array.from({ length: added }, () => ({ inserted: true })), ...Array.from({ length: updated }, () => ({ inserted: false }))]);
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
    expect(await response.json()).toEqual({ received: 100, skipped: 0, offTopic: 0, added: 100, updated: 0 });
  });

  it("sends a job listed twice on the page only once, with the date one of them has", async () => {
    const seen = mockDb(2);
    const twin = { ...item(1), url: "https://id.jobstreet.com/job/99", location: "Jakarta (Hybrid)", postedAt: "2026-12-20" };
    const response = await bulk({ jobs: [item(1), twin, item(2)] });
    expect(await response.json()).toMatchObject({ received: 3, added: 2 });
    const hashes = seen[0].params.filter((p) => /^[0-9a-f]{64}$/.test(String(p)));
    expect(hashes).toHaveLength(2);
    expect(new Set(hashes).size).toBe(2);
    expect(seen[0].params).toContain("https://id.jobstreet.com/job/99");
    expect(seen[0].params).not.toContain("https://id.jobstreet.com/job/1");
  });

  it("adds new jobs to the Feed, skips bad ones and reports how many were really new", async () => {
    const seen = mockDb(1);
    const response = await bulk({ jobs: [item(1), item(2), { ...item(3), url: "javascript:x" }, "junk", { ...item(5), title: " " }] });
    expect(await response.json()).toEqual({ received: 5, skipped: 3, offTopic: 0, added: 1, updated: 0 });
    expect(seen).toHaveLength(1);
    // A job already there keeps its status and details: the only update is a missing posted date.
    expect(seen[0].sql).toContain('on conflict ("dedupe_hash") do update set "posted_at" = excluded.posted_at');
    expect(seen[0].sql).toContain("is null and excluded.posted_at is not null");
    expect(seen[0].sql).not.toContain("feed_status\" =");
    expect(seen[0].params).toEqual(expect.arrayContaining(["jobstreet", "id_private", "new", "Dev 1", "Dev 2"]));
  });

  it("skips jobs whose title doesn't fit the Settings keywords, and says how many", async () => {
    const seen = mockDb(1, 0, { includeKeywords: ["Web Developer"], excludeKeywords: ["Intern"] });
    const titles = ["Web Developer", "Accounting Manager", "Web Developer Intern"];
    const response = await bulk({ jobs: titles.map((title, i) => ({ ...item(i), title })) });
    expect(await response.json()).toEqual({ received: 3, skipped: 0, offTopic: 2, added: 1, updated: 0 });
    expect(seen[0].params).toContain("Web Developer");
    expect(seen[0].params).not.toContain("Accounting Manager");
  });

  it("keeps the posted date, and keeps a job whose date is bad", async () => {
    const seen = mockDb(2);
    const response = await bulk({ jobs: [{ ...item(1), postedAt: "2026-12-17" }, { ...item(2), postedAt: "yesterday" }] });
    expect(await response.json()).toMatchObject({ skipped: 0, added: 2 });
    expect(seen[0].params).toContain("2026-12-17T00:00:00+07:00");
    expect(seen[0].params).not.toContain("yesterday");
  });

  it("counts a job that only got its posted date filled in as updated, not added", async () => {
    mockDb(1, 2);
    const response = await bulk({ jobs: [item(1), item(2), item(3)] });
    expect(await response.json()).toEqual({ received: 3, skipped: 0, offTopic: 0, added: 1, updated: 2 });
  });

  it("does not touch the database when every job is unreadable", async () => {
    expect(await (await bulk({ jobs: [{ url: "nope" }] })).json()).toEqual({ received: 1, skipped: 1, offTopic: 0, added: 0, updated: 0 });
    expect(getDb).not.toHaveBeenCalled();
  });

  it("answers 500 with a JSON error when the database fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await bulk({ jobs: [item(1)] });
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "Could not save" });
  });
});
