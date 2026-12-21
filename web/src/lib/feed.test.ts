import { describe, expect, it } from "vitest";

import { escapeLike, feedHref, formatDate, formatSalary, matchLabel, parseFilters, SORTS } from "./feed";

describe("parseFilters", () => {
  it("keeps known values and takes the first of repeated ones", () => {
    expect(
      parseFilters({ tab: "remote", q: " react ", source: ["jobicy", "x"], region: "apac", level: "junior" }),
    ).toEqual({ tab: "remote", q: "react", source: "jobicy", region: "apac", level: "junior", sort: "" });
  });

  it("drops unknown values", () => {
    expect(parseFilters({ tab: "nope", source: "toString", region: "eu", level: "boss" })).toEqual({
      tab: "",
      q: "",
      source: "",
      region: "",
      level: "",
      sort: "",
    });
  });

  it("reads the sort and ignores unknown ones", () => {
    expect(parseFilters({ sort: "match" }).sort).toBe("match");
    expect(parseFilters({ sort: "newest" }).sort).toBe("");
    expect(parseFilters({ sort: "toString" }).sort).toBe("");
    expect(Object.keys(SORTS)).toEqual(["", "match"]);
  });
});

it("feedHref leaves out empty filters", () => {
  expect(feedHref(parseFilters({}))).toBe("/");
  expect(feedHref(parseFilters({ tab: "remote", q: "a&b" }))).toBe("/?tab=remote&q=a%26b");
  expect(feedHref(parseFilters({ sort: "match" }))).toBe("/?sort=match");
});

it("escapeLike treats wildcards as text", () => {
  expect(escapeLike("100%_\\")).toBe("100\\%\\_\\\\");
});

it("formatSalary prefers monthly IDR", () => {
  expect(formatSalary(15_000_000, "$1,000")).toBe("Rp 15.000.000 / month");
  expect(formatSalary(null, "$1,000")).toBe("$1,000");
  expect(formatSalary(null, null)).toBe("—");
});

it("matchLabel buckets a percentile score and says nothing for an unscored job", () => {
  expect(matchLabel(null)).toBeNull();
  expect(matchLabel(1)).toBe("Strong");
  expect(matchLabel(0.75)).toBe("Strong");
  expect(matchLabel(0.74)).toBe("Maybe");
  expect(matchLabel(0.4)).toBe("Maybe");
  expect(matchLabel(0.39)).toBe("Weak");
  expect(matchLabel(0)).toBe("Weak");
});

it("formatDate shows the day in Jakarta and a dash for nothing", () => {
  expect(formatDate(null)).toBe("—");
  expect(formatDate("2026-12-21T20:00:00+00:00")).toBe("22 Dec");
  expect(formatDate("2026-12-21T20:00:00+00:00", true)).toBe("22 Dec 2026");
});
