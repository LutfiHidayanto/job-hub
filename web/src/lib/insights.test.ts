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
    location: null,
    workMode: null,
    postedAt: null,
    createdAt: "2026-12-23T00:00:00+00:00",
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
  const city = insightsQuery(drizzle.mock(), parseInsightFilters({ city: "Bogor" })).toSQL();
  expect(city.params).toEqual(["dismissed", "\\m(bogor)\\M"]);
  const some = insightsQuery(drizzle.mock(), parseInsightFilters({ tab: "remote", category: "data" })).toSQL();
  expect(some.params).toEqual(["dismissed", "remote", "data"]);
});

describe("place, company and date numbers", () => {
  const now = new Date("2026-12-23T05:00:00Z"); // a Wednesday

  it("groups districts into cities and counts onsite places it does not know", () => {
    const rows = [
      row({ location: "Menteng, Jakarta Pusat", workMode: "onsite" }),
      row({ location: "South Jakarta", workMode: "hybrid" }),
      row({ location: "Jawa Tengah", workMode: "onsite" }),
      row({ location: "Anywhere in the World", workMode: "remote" }),
    ];
    const found = summarize(rows, [], now);
    expect(found.cities).toEqual({ stated: 2, top: [{ name: "Jakarta", count: 2 }] });
    expect(found.modes).toEqual({ remote: 1, hybrid: 1, onsite: 2, unstated: 0 });
  });

  it("counts a job in two cities once in the total and for each city", () => {
    const found = summarize([row({ location: "Jakarta, Bandung" })], [], now);
    expect(found.cities).toEqual({ stated: 1, top: [{ name: "Bandung", count: 1 }, { name: "Jakarta", count: 1 }] });
  });

  it("ranks the companies hiring most", () => {
    const found = summarize([row({ company: "B" }), row({ company: "A" }), row({ company: "B" })], [], now);
    expect(found.companies).toEqual([{ name: "B", count: 2 }, { name: "A", count: 1 }]);
  });

  it("counts jobs by the week they were posted, Monday first, in Jakarta time", () => {
    const rows = [
      row({ postedAt: "2026-12-21T01:00:00+00:00" }),
      // Sunday evening UTC is already Monday in Jakarta.
      row({ postedAt: "2026-12-20T20:00:00+00:00" }),
      row({ postedAt: "2026-12-16T00:00:00+00:00" }),
      // No posted date: the day it was first seen stands in.
      row({ postedAt: null, createdAt: "2026-12-22T00:00:00+00:00" }),
      row({ postedAt: "2026-01-01T00:00:00+00:00" }),
    ];
    const weeks = summarize(rows, [], now).weeks;
    expect(weeks).toHaveLength(6);
    expect(weeks.at(-1)).toEqual({ start: "2026-12-21", count: 3 });
    expect(weeks.at(-2)).toEqual({ start: "2026-12-14", count: 1 });
  });
});
