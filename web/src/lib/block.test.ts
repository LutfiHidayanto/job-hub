import { drizzle } from "drizzle-orm/neon-http";
import { describe, expect, it } from "vitest";

import { addBlockedCompany, entriesToDrop } from "./block";

describe("addBlockedCompany", () => {
  const { sql, params } = addBlockedCompany(drizzle.mock(), 7).toSQL();

  it("appends the job's company in one statement, only when it isn't listed yet", () => {
    expect(sql).toContain("array_append");
    expect(sql).toContain("select company from");
    expect(sql).toContain("any(");
    expect(sql).toContain("not");
    expect(params).toContain(7);
  });

  it("marks the settings as changed, so an open Settings page can't save the old list back", () => {
    expect(sql).toContain('"updated_at" = now()');
  });
});

describe("entriesToDrop", () => {
  const list = ["sekuritas", "PT Acme Forex", "pialang"];

  it("is every entry that matches the company name", () => {
    expect(entriesToDrop("PT Trimegah Sekuritas Indonesia", list)).toEqual(["sekuritas"]);
    expect(entriesToDrop("PT Acme Forex", list)).toEqual(["PT Acme Forex"]);
  });

  it("is empty when nothing matches", () => {
    expect(entriesToDrop("Beta Tech", list)).toEqual([]);
  });
});
