import { drizzle } from "drizzle-orm/pg-proxy";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { POST } from "./route";

const TOKEN = "e".repeat(32);
const getDb = vi.fn();
vi.mock("@/db", () => ({ getDb: () => getDb() }));

beforeEach(() => {
  getDb.mockReset();
  getDb.mockImplementation(() => {
    throw new Error("database reached");
  });
  vi.stubEnv("EMAIL_TOKEN", TOKEN);
  vi.stubEnv("EXTENSION_TOKEN", "x".repeat(32));
});
afterEach(() => vi.unstubAllEnvs());

function send(body: unknown, token: string | null = TOKEN) {
  return POST(
    new Request("http://localhost/api/email", {
      method: "POST",
      headers: token ? { authorization: `Bearer ${token}` } : {},
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
}

/** Answers the applications query with `apps`, and each insert with a row unless `duplicate`. */
function mockDb(apps: unknown[][], duplicate = false) {
  const statements: { sql: string; params: unknown[] }[] = [];
  const db = drizzle(async (sql: string, params: unknown[]) => {
    statements.push({ sql, params });
    if (sql.startsWith("select")) return { rows: apps };
    return { rows: duplicate ? [] : [[1]] };
  });
  getDb.mockReturnValue(db as never);
  return statements;
}

const email = {
  messageId: "m1",
  from: "Acme HR <hr@acme.example>",
  subject: "Interview for Backend Developer",
  date: "2026-12-29T10:00:00Z",
  text: "SECRET-BODY please join us",
};

describe("POST /api/email", () => {
  it.each([
    ["no token", null],
    ["a wrong token", "w".repeat(32)],
    ["the extension's token", "x".repeat(32)],
  ])("answers 401 to %s without touching the database", async (_name, token) => {
    expect((await send({ emails: [email] }, token)).status).toBe(401);
    expect(getDb).not.toHaveBeenCalled();
  });

  it("refuses everything when EMAIL_TOKEN is unset or short", async () => {
    for (const configured of ["", "short"]) {
      vi.stubEnv("EMAIL_TOKEN", configured);
      expect((await send({ emails: [email] }, configured)).status).toBe(401);
    }
  });

  it("refuses bad bodies", async () => {
    for (const body of ["{", { emails: [] }, { emails: "x" }, { emails: Array(51).fill(email) }]) {
      expect((await send(body)).status).toBe(400);
    }
  });

  it("stores a suggestion with its application and never the email's text", async () => {
    const statements = mockDb([[7, "Acme", "Backend Developer"]]);
    const response = await send({ emails: [email] });
    expect(await response.json()).toEqual({ added: 1, skipped: 0 });
    const insert = statements.at(-1)!;
    expect(insert.sql).toContain('insert into "email_suggestions"');
    expect(insert.sql).toContain("on conflict");
    expect(insert.params).toContain(7);
    expect(insert.params).toContain("interview");
    expect(JSON.stringify(insert.params)).not.toContain("SECRET-BODY");
  });

  it("drops mail that is unclear and matches nothing", async () => {
    const statements = mockDb([[7, "Acme", "Backend Developer"]]);
    const response = await send({ emails: [{ ...email, from: "news@shop.example", subject: "Sale", text: "Hi" }] });
    expect(await response.json()).toEqual({ added: 0, skipped: 1 });
    expect(statements.filter((s) => s.sql.startsWith("insert"))).toHaveLength(0);
  });

  it("counts a message seen before as skipped", async () => {
    mockDb([[7, "Acme", "Backend Developer"]], true);
    expect(await (await send({ emails: [email] })).json()).toEqual({ added: 0, skipped: 1 });
  });
});

describe("large batches", () => {
  it("accepts a full batch of long non-Latin emails", async () => {
    mockDb([]);
    const emails = Array.from({ length: 50 }, (_, i) => ({ ...email, messageId: `m${i}`, text: "好".repeat(5000) }));
    expect((await send({ emails })).status).toBe(200);
  });
});
