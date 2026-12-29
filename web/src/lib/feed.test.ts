import { describe, expect, it } from "vitest";

import { escapeLike, feedHref, formatDate, formatExperience, formatSalary, matchLabel, parseFilters, SORTS, FEED_SOURCES, SOURCE_NAMES } from "./feed";

describe("parseFilters", () => {
  it("keeps known values and takes the first of repeated ones", () => {
    expect(
      parseFilters({ tab: "remote", q: " react ", source: ["jobicy", "x"], region: "apac", level: "junior" }),
    ).toEqual({ tab: "remote", q: "react", source: "jobicy", region: "apac", level: "junior", sort: "", category: "", fresh: "", skill: "",
      city: "", mode: "", pay: "", minpay: "", days: "" });
  });

  it("drops unknown values", () => {
    expect(parseFilters({ tab: "nope", source: "toString", region: "eu", level: "boss" })).toEqual({
      tab: "",
      q: "",
      source: "",
      region: "",
      level: "",
      sort: "",
      category: "",
      fresh: "",
      skill: "",
      city: "",
      mode: "",
      pay: "",
      minpay: "",
      days: "",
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

describe("job requirement filters", () => {
  it("reads category, fresh graduate and skill, spelling the skill our way", () => {
    const filters = parseFilters({ category: "mobile", fresh: "yes", skill: " reactjs " });
    expect([filters.category, filters.fresh, filters.skill]).toEqual(["mobile", "yes", "React"]);
  });

  it("drops unknown choices and keeps an unlisted skill as typed, within a limit", () => {
    const filters = parseFilters({ category: "chef", fresh: "no", skill: "w".repeat(200) });
    expect([filters.category, filters.fresh, filters.skill.length]).toEqual(["", "", 50]);
  });

  it("keeps them in feed links", () => {
    expect(feedHref(parseFilters({ category: "data", skill: "SQL" }))).toBe("/?category=data&skill=SQL");
  });
});

it("formatExperience reads the way a person would say it", () => {
  expect(formatExperience(null, null)).toBeNull();
  expect(formatExperience(0, null)).toBe("No experience needed");
  expect(formatExperience(0, 1)).toBe("0–1 years");
  expect(formatExperience(1, null)).toBe("1+ year");
  expect(formatExperience(3, 3)).toBe("3 years");
  expect(formatExperience(1, 1)).toBe("1 year");
  expect(formatExperience(3, 5)).toBe("3–5 years");
  expect(formatExperience(10, null)).toBe("10+ years");
});

describe("place, pay and date filters", () => {
  it("reads known values only", () => {
    const filters = parseFilters({ city: "Bandung", mode: "hybrid", pay: "yes", minpay: "7,5", days: "7" });
    expect([filters.city, filters.mode, filters.pay, filters.minpay, filters.days]).toEqual([
      "Bandung", "hybrid", "yes", "7.5", "7",
    ]);
    const bad = parseFilters({ city: "Atlantis", mode: "boat", pay: "no", minpay: "-3", days: "5" });
    expect([bad.city, bad.mode, bad.pay, bad.minpay, bad.days]).toEqual(["", "", "", "", ""]);
  });
});

it("filters by JobStreet, which only the extension saves from, but offers no scraper for it", () => {
  expect(parseFilters({ source: "jobstreet" }).source).toBe("jobstreet");
  expect(FEED_SOURCES.jobstreet).toBe("JobStreet");
  expect(SOURCE_NAMES).not.toHaveProperty("jobstreet");
});
