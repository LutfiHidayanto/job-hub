import { drizzle } from "drizzle-orm/neon-http";
import { describe, expect, it } from "vitest";

import { parseFilters } from "./feed";
import { jobsQuery } from "./jobs";

const sqlFor = (params: Record<string, string>) =>
  jobsQuery(drizzle.mock(), parseFilters(params)).toSQL().sql;

describe("jobsQuery", () => {
  it("never selects the 384-number embedding", () => {
    expect(sqlFor({})).not.toContain("embedding");
  });

  it("selects what the feed shows, including the match fields", () => {
    const sql = sqlFor({});
    for (const column of ["match_score", "match_reasons", "restriction_note", "apply_url", "feed_status"]) {
      expect(sql).toContain(column);
    }
  });

  it("orders by newest by default", () => {
    const sql = sqlFor({});
    expect(sql).toContain('"posted_at" desc nulls last');
    expect(sql).not.toMatch(/order by "jobs"."match_score"/);
  });

  it("orders by match score first when asked, unscored jobs last, then newest", () => {
    const sql = sqlFor({ sort: "match" });
    expect(sql).toMatch(/order by "jobs"\."match_score" desc nulls last, "jobs"\."posted_at" desc nulls last/);
  });

  it("still hides dismissed jobs", () => {
    expect(sqlFor({ sort: "match" })).toContain('"feed_status" <>');
  });
});
