import { drizzle } from "drizzle-orm/neon-http";
import { describe, expect, it } from "vitest";

import { latestRunsQuery, recentRunsQuery, summarize, type Run } from "./health";

const NOW = new Date("2026-12-21T12:00:00Z");

function run(source: string, overrides: Partial<Run> = {}): Run {
  return {
    id: 1,
    source,
    startedAt: "2026-12-21 06:00:00+00",
    finishedAt: "2026-12-21 06:01:00+00",
    status: "success",
    jobsFound: 10,
    newJobsAdded: 2,
    errorMessage: null,
    ...overrides,
  };
}

describe("summarize", () => {
  it("uses each source's newest run (runs come newest first)", () => {
    const [row] = summarize(
      [run("glints", { id: 2, status: "failed" }), run("glints", { id: 1 })],
      ["glints"],
      NOW,
    );
    expect(row).toMatchObject({ source: "glints", name: "Glints", status: "failed", stale: false });
    expect(row.run?.id).toBe(2);
  });

  it("lists an enabled source that never ran, flagged", () => {
    expect(summarize([], ["dealls"], NOW)).toMatchObject([
      { source: "dealls", status: "never", stale: true, run: null },
    ]);
  });

  it("flags a source whose last run is over a day old", () => {
    const [row] = summarize([run("kalibrr", { startedAt: "2026-12-20 11:00:00+00" })], ["kalibrr"], NOW);
    expect(row.stale).toBe(true);
  });

  it("keeps a disabled source that has run, after the enabled ones", () => {
    const rows = summarize([run("jobicy")], ["glints"], NOW);
    expect(rows.map((row) => row.source)).toEqual(["glints", "jobicy"]);
  });

  it("gives the daily sources 36 hours before they are flagged", () => {
    const startedAt = "2026-12-20 04:00:00+00"; // 32 hours before NOW
    const [daily, regular] = summarize([run("linkedin", { startedAt }), run("glints", { startedAt })], [], NOW);
    expect([daily.stale, regular.stale]).toEqual([false, true]);
  });

  it("names the page watchers", () => {
    expect(summarize([run("watch-sscasn")], [], NOW)[0].name).toBe("Page watch: sscasn");
  });

  it("falls back to the source id for an unknown name", () => {
    expect(summarize([run("newboard")], [], NOW)[0].name).toBe("newboard");
  });
});

describe("health queries", () => {
  it("takes the newest run of each source, with no cut-off that could hide one that stopped", () => {
    const { sql } = latestRunsQuery(drizzle.mock()).toSQL();
    expect(sql).toContain('distinct on ("scrape_runs"."source")');
    expect(sql).toContain('order by "scrape_runs"."source", "scrape_runs"."started_at" desc');
    expect(sql).not.toContain("limit");
  });

  it("lists recent runs without the page watchers", () => {
    const { sql, params } = recentRunsQuery(drizzle.mock()).toSQL();
    expect(sql).toContain("not like");
    expect(params).toEqual(["watch-%", 10]);
  });
});
