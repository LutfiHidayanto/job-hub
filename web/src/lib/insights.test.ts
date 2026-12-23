import { drizzle } from "drizzle-orm/neon-http";
import { describe, expect, it } from "vitest";

import { insightsQuery, median, parseInsightFilters, summarize, type InsightRow } from "./insights";

function row(over: Partial<InsightRow> = {}): InsightRow {
  return {
    company: "Acme",
    track: "id_private",
    category: "backend",
    skills: null,
    minYears: null,
    freshGrad: null,
    salaryMonthlyIdr: null,
    ...over,
  };
}

describe("summarize", () => {
  it("counts technical skills once per job and leaves office and people skills out", () => {
    const found = summarize(
      [row({ skills: ["Python", "Excel", "Teamwork"] }), row({ skills: ["python", "SQL"] }), row()],
      [],
    );
    expect(found.total).toBe(3);
    expect(found.skills).toEqual({
      stated: 2,
      top: [
        { name: "Python", count: 2 },
        { name: "SQL", count: 1 },
      ],
    });
  });

  it("lists the asked-for skills you don't have, under any spelling", () => {
    const rows = [row({ skills: ["React", "Go", "Docker"] })];
    expect(summarize(rows, ["reactjs", "golang"]).missing).toEqual([{ name: "Docker", count: 1 }]);
    // With no profile there is nothing to compare against.
    expect(summarize(rows, []).missing).toEqual([]);
  });

  it("buckets the years asked for and counts fresh graduate answers", () => {
    const found = summarize(
      [0, 1, 2, 3, 4, 7, null].map((minYears) => row({ minYears })),
      [],
    );
    expect(found.years.stated).toBe(6);
    expect(found.years.buckets.map((b) => b.count)).toEqual([1, 1, 1, 2, 1]);
    const fresh = summarize([row({ freshGrad: true }), row({ freshGrad: false }), row(), row()], []).fresh;
    expect(fresh).toEqual({ yes: 1, no: 1, unstated: 2 });
  });

  it("gives a median salary per category, remote and local apart, only from 3 jobs up", () => {
    const local = [10, 30, 20].map((salaryMonthlyIdr) => row({ salaryMonthlyIdr }));
    const remote = [90, 80].map((salaryMonthlyIdr) => row({ salaryMonthlyIdr, track: "remote" }));
    expect(summarize([...local, ...remote], []).salary).toEqual({
      local: [{ category: "backend", median: 20, count: 3 }],
      remote: [],
    });
  });

  it("counts jobs per category, leaving unread rows out", () => {
    const found = summarize([row(), row({ category: "data" }), row({ category: "data" }), row({ category: null })], []);
    expect(found.categories).toEqual([
      { name: "data", count: 2 },
      { name: "backend", count: 1 },
    ]);
  });
});

it("median takes the middle, or the mean of the two middles", () => {
  expect(median([3, 1, 2])).toBe(2);
  expect(median([4, 1, 2, 3])).toBe(2.5);
});

it("insightsQuery skips dismissed jobs and applies only the chosen filters", () => {
  const all = insightsQuery(drizzle.mock(), parseInsightFilters({ tab: "nope", category: "chef" })).toSQL();
  expect(all.params).toEqual(["dismissed"]);
  const some = insightsQuery(drizzle.mock(), parseInsightFilters({ tab: "remote", category: "data" })).toSQL();
  expect(some.params).toEqual(["dismissed", "remote", "data"]);
});
