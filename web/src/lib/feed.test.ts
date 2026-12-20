import { describe, expect, it } from "vitest";

import { escapeLike, feedHref, formatSalary, parseFilters } from "./feed";

describe("parseFilters", () => {
  it("keeps known values and takes the first of repeated ones", () => {
    expect(
      parseFilters({ tab: "remote", q: " react ", source: ["jobicy", "x"], region: "apac", level: "junior" }),
    ).toEqual({ tab: "remote", q: "react", source: "jobicy", region: "apac", level: "junior" });
  });

  it("drops unknown values", () => {
    expect(parseFilters({ tab: "nope", source: "toString", region: "eu", level: "boss" })).toEqual({
      tab: "",
      q: "",
      source: "",
      region: "",
      level: "",
    });
  });
});

it("feedHref leaves out empty filters", () => {
  expect(feedHref(parseFilters({}))).toBe("/");
  expect(feedHref(parseFilters({ tab: "remote", q: "a&b" }))).toBe("/?tab=remote&q=a%26b");
});

it("escapeLike treats wildcards as text", () => {
  expect(escapeLike("100%_\\")).toBe("100\\%\\_\\\\");
});

it("formatSalary prefers monthly IDR", () => {
  expect(formatSalary(15_000_000, "$1,000")).toBe("Rp 15.000.000 / month");
  expect(formatSalary(null, "$1,000")).toBe("$1,000");
  expect(formatSalary(null, null)).toBe("—");
});
