import { drizzle } from "drizzle-orm/neon-http";
import { describe, expect, it } from "vitest";

import { parseFilters } from "./feed";
import { jobDetailQuery, jobsQuery } from "./jobs";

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

describe("jobDetailQuery", () => {
  const { sql, params } = jobDetailQuery(drizzle.mock(), 42).toSQL();

  it("selects the detail fields but never the embedding", () => {
    expect(sql).not.toContain("embedding");
    for (const column of ["description_snippet", "deadline_at", "work_mode", "track", "match_reasons"]) {
      expect(sql).toContain(column);
    }
  });

  it("finds one job by id", () => {
    expect(sql).toContain('"jobs"."id" = $1');
    expect(params).toEqual([42]);
  });
});

describe("job requirement filters in SQL", () => {
  it("selects what the rows show", () => {
    const sql = sqlFor({});
    for (const column of ["category", "min_years", "max_years", "fresh_grad", "skills"]) {
      expect(sql).toContain(column);
    }
  });

  it("filters only when asked", () => {
    expect(sqlFor({})).not.toContain("unnest");
    const { sql, params } = jobsQuery(
      drizzle.mock(),
      parseFilters({ category: "mobile", fresh: "yes", skill: "golang" }),
    ).toSQL();
    expect(sql).toContain('"category" = ');
    expect(sql).toContain('"fresh_grad" = ');
    expect(sql).toContain("unnest");
    expect(params).toEqual(expect.arrayContaining(["mobile", true, "go"]));
  });
});

describe("place, pay and date filters in SQL", () => {
  const query = (params: Record<string, string>) => jobsQuery(drizzle.mock(), parseFilters(params)).toSQL();

  it("adds nothing until asked", () => {
    expect(query({}).sql).not.toContain("~*");
    expect(query({}).sql).not.toContain("interval");
  });

  it("searches the location for the city, and filters work mode, pay and age", () => {
    const { sql, params } = query({ city: "Bandung", mode: "remote", minpay: "8", days: "3" });
    expect(sql).toContain('"location" ~* ');
    expect(sql).toContain('"work_mode" = ');
    expect(sql).toContain('"salary_monthly_idr" >= ');
    expect(sql).toContain("interval");
    expect(params).toEqual(expect.arrayContaining(["\\m(bandung|cimahi)\\M", "remote", 8_000_000, 3]));
  });

  it("can ask for a stated salary without an amount", () => {
    expect(query({ pay: "yes" }).sql).toContain('"salary_monthly_idr" is not null');
  });
});
