import { describe, expect, it } from "vitest";

import { isBlockedCompany, markBlocked } from "./blocked";

const LIST = ["pialang", "sekuritas", "berjangka", "broker", "forex"];

describe("isBlockedCompany", () => {
  it("matches an entry's words anywhere in the company name, ignoring case", () => {
    expect(isBlockedCompany("PT Trimegah Sekuritas Indonesia Tbk", LIST)).toBe(true);
    expect(isBlockedCompany("PT. Rifan Financindo BERJANGKA", LIST)).toBe(true);
    expect(isBlockedCompany("Acme Forex Ltd", LIST)).toBe(true);
  });

  it("needs every word of a multi-word entry, in any order", () => {
    expect(isBlockedCompany("Global Asia Trading", ["asia trading"])).toBe(true);
    expect(isBlockedCompany("Asia Pacific", ["asia trading"])).toBe(false);
  });

  it("matches whole words only: Security is not Sekuritas, Brokerage is not Broker", () => {
    expect(isBlockedCompany("PT Security Systems", LIST)).toBe(false);
    expect(isBlockedCompany("Cloud Brokerage Platform", ["broker"])).toBe(false);
    expect(isBlockedCompany("Cloud Brokerage Platform", [...LIST, "brokerage"])).toBe(true);
  });

  it("blocks nothing for an empty or blank list", () => {
    expect(isBlockedCompany("PT Sekuritas", [])).toBe(false);
    expect(isBlockedCompany("PT Sekuritas", ["", "  "])).toBe(false);
  });
});

describe("markBlocked", () => {
  const rows = [
    { id: 1, company: "PT Alpha Sekuritas" },
    { id: 2, company: "Beta Tech" },
    { id: 3, company: "Gamma Forex" },
    { id: 4, company: "Delta Labs" },
  ];

  it("tags blocked rows and keeps the order when sorted by newest", () => {
    const out = markBlocked(rows, LIST, "");
    expect(out.map((r) => r.id)).toEqual([1, 2, 3, 4]);
    expect(out.map((r) => r.blocked)).toEqual([true, false, true, false]);
  });

  it("moves blocked rows to the bottom under best match, keeping each group's order", () => {
    expect(markBlocked(rows, LIST, "match").map((r) => r.id)).toEqual([2, 4, 1, 3]);
  });
});
