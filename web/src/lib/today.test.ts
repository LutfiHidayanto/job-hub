import { drizzle } from "drizzle-orm/neon-http";
import { describe, expect, it } from "vitest";

import {
  addDays,
  countLabel,
  deadlinesQuery,
  followUpQuery,
  nextActionsQuery,
  savedQuery,
  strongNewQuery,
  daysBetween,
  deadlineTone,
  relativeDays,
} from "./today";

const db = drizzle.mock();
const q = (query: { toSQL: () => { sql: string; params: unknown[] } }) => query.toSQL();

describe("addDays", () => {
  it("moves a calendar date across month and year ends", () => {
    expect(addDays("2026-12-22", 7)).toBe("2026-12-29");
    expect(addDays("2026-12-28", 7)).toBe("2027-01-04");
    expect(addDays("2026-03-01", -14)).toBe("2026-02-15");
  });
});

describe("daysBetween", () => {
  it("counts whole days from an earlier date to a later one", () => {
    expect(daysBetween("2026-12-01", "2026-12-22")).toBe(21);
    expect(daysBetween("2026-12-22", "2026-12-22")).toBe(0);
  });
});

describe("deadlinesQuery", () => {
  const { sql, params } = q(deadlinesQuery(db, "2026-12-22"));

  it("looks at the application's deadline, else the job's, from today to a week ahead", () => {
    expect(sql).toContain("coalesce");
    expect(sql).toContain("between");
    expect(params).toEqual(expect.arrayContaining(["2026-12-22", "2026-12-29"]));
  });

  it("skips closed stages and jobs already applied to, soonest first, ten at most", () => {
    expect(sql).toContain("not in");
    expect(params).toEqual(expect.arrayContaining(["Rejected", "Ghosted"]));
    expect(sql).toContain('"applied_at" is null');
    expect(sql).toContain("asc");
    expect(params).toContain(10);
  });
});

describe("nextActionsQuery", () => {
  const { sql, params } = q(nextActionsQuery(db, "2026-12-22"));
  it("takes actions due today or earlier on open applications, oldest first", () => {
    expect(sql).toContain('"next_action_date" <= ');
    expect(params).toContain("2026-12-22");
    expect(sql).toContain("not in");
    expect(sql).toContain("asc");
    expect(params).toContain(10);
  });
});

describe("savedQuery", () => {
  const { sql, params } = q(savedQuery(db));
  it("takes saved jobs with an application that has no applied date, longest waiting first", () => {
    expect(sql).toContain('"applied_at" is null');
    expect(params).toEqual(expect.arrayContaining(["saved", "Rejected", "Ghosted"]));
    expect(sql).toContain('"updated_at" asc');
    // A card dragged past Applied before it was dated is not waiting for you.
    expect(sql).toContain('"position" < (select');
  });
});

describe("countLabel", () => {
  it("says there may be more once a section is full", () => {
    expect([0, 9, 10].map(countLabel)).toEqual(["0", "9", "10+"]);
  });
});

describe("strongNewQuery", () => {
  const { sql, params } = q(strongNewQuery(db, "2026-12-22"));
  it("takes new jobs scored Strong that arrived in the last week, best first", () => {
    expect(params).toEqual(expect.arrayContaining(["new", 0.75]));
    expect(sql).toContain('"match_score" >= ');
    expect(sql).toContain('"created_at" >= ');
    expect(sql).toContain("desc");
    // The week starts at midnight in Jakarta, not in the database's time zone.
    expect(sql).toContain("at time zone 'Asia/Jakarta'");
  });
  it("asks for more than it shows, since blocked companies are dropped afterwards", () => {
    expect(params.some((p) => typeof p === "number" && p > 10)).toBe(true);
  });
});

describe("followUpQuery", () => {
  const { sql, params } = q(followUpQuery(db, "2026-12-22"));
  it("takes applications still in Applied since at least 14 days, longest first", () => {
    // The Applied stage is the one Apply uses: named "Applied", else the second open stage.
    expect(sql).toContain("offset 1");
    expect(sql).toContain("'Applied'");
    expect(params).toContain("2026-12-08");
    expect(sql).toContain('"applied_at" <= ');
    expect(sql).toContain("asc");
  });
});

describe("relativeDays", () => {
  it("words a day offset", () => {
    expect([0, 1, -1, 3, -14].map(relativeDays)).toEqual(["today", "tomorrow", "yesterday", "in 3 days", "14 days ago"]);
  });
});

describe("deadlineTone", () => {
  it("warns within three days and flags a missed deadline", () => {
    expect([-1, -10].map(deadlineTone)).toEqual(["danger", "danger"]);
    expect([0, 3].map(deadlineTone)).toEqual(["warning", "warning"]);
    expect([4, 30].map(deadlineTone)).toEqual(["neutral", "neutral"]);
  });
});
