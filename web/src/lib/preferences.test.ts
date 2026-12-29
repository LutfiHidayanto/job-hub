import { describe, expect, it } from "vitest";

import { MATCH_SUMMARY_MAX, parseMatchProfile, parsePreferences, parseStageName, swapped } from "./preferences";

function form(entries: [string, string][]): FormData {
  const data = new FormData();
  for (const [name, value] of entries) data.append(name, value);
  return data;
}

describe("parsePreferences", () => {
  it("reads every field", () => {
    expect(
      parsePreferences(
        form([
          ["includeKeywords", " Backend Developer \r\n\r\nDevOps\nDevOps"],
          ["excludeKeywords", "PHP"],
          ["seniorityLevels", "junior"],
          ["seniorityLevels", "mid"],
          ["locations", "Jakarta"],
          ["remoteRegions", "apac"],
          ["minSalaryIdr", "8.000.000"],
          ["enabledSources", "himalayas"],
          ["enabledSources", "jobicy"],
          ["blockedCompanies", " Sekuritas \n\nPT Acme Forex\nsekuritas"],
        ]),
      ),
    ).toEqual({
      includeKeywords: ["Backend Developer", "DevOps"],
      excludeKeywords: ["PHP"],
      seniorityLevels: ["junior", "mid"],
      locations: ["Jakarta"],
      remoteRegions: ["apac"],
      minSalaryIdr: 8_000_000,
      enabledSources: ["himalayas", "jobicy"],
      blockedCompanies: ["Sekuritas", "PT Acme Forex", "sekuritas"],
    });
  });

  it("gives empty lists and no minimum for an empty form", () => {
    expect(parsePreferences(form([["minSalaryIdr", " "]]))).toEqual({
      includeKeywords: [],
      excludeKeywords: [],
      seniorityLevels: [],
      locations: [],
      remoteRegions: [],
      minSalaryIdr: null,
      enabledSources: [],
      blockedCompanies: [],
    });
  });

  it("drops unknown checkbox values", () => {
    const parsed = parsePreferences(
      form([
        ["seniorityLevels", "boss"],
        ["remoteRegions", "toString"],
        ["enabledSources", "jobstreet"],
      ]),
    );
    expect([parsed.seniorityLevels, parsed.remoteRegions, parsed.enabledSources]).toEqual([[], [], []]);
  });

  it("caps the number and length of keywords", () => {
    const lines = Array.from({ length: 150 }, (_, i) => `${i} ${"x".repeat(200)}`).join("\n");
    const { includeKeywords } = parsePreferences(form([["includeKeywords", lines]]));
    expect(includeKeywords).toHaveLength(100);
    expect(includeKeywords[0]).toHaveLength(100);
  });

  it("keeps every blocked company, since the Block button adds them without a limit", () => {
    const names = Array.from({ length: 150 }, (_, i) => `PT ${i}`);
    const data = new FormData();
    data.set("blockedCompanies", names.join("\n"));
    expect(parsePreferences(data).blockedCompanies).toEqual(names);
  });

  it.each(["-1", "8jt", "1e6", "9".repeat(20), "8.5", "8.500.000,00", "8,000,000.00", "1000000000000"])("refuses salary %s", (value) => {
    expect(() => parsePreferences(form([["minSalaryIdr", value]]))).toThrow("Invalid salary");
  });
});

describe("parseStageName", () => {
  it("trims and cuts the name", () => {
    expect(parseStageName(form([["name", `  ${"a".repeat(80)} `]]))).toHaveLength(50);
  });

  it.each(["", "   "])("refuses %j", (name) => {
    expect(() => parseStageName(form([["name", name]]))).toThrow("Invalid stage name");
  });
});

describe("swapped", () => {
  it("moves an id one place up or down", () => {
    expect(swapped([1, 2, 3], 2, -1)).toEqual([2, 1, 3]);
    expect(swapped([1, 2, 3], 2, 1)).toEqual([1, 3, 2]);
  });

  it.each([
    [1, -1],
    [3, 1],
    [9, 1],
  ] as const)("returns null when %i can't move %i", (id, step) => {
    expect(swapped([1, 2, 3], id, step)).toBeNull();
  });
});

describe("parseMatchProfile", () => {
  it("reads skills one per line and a summary", () => {
    expect(
      parseMatchProfile(
        form([
          ["matchSkills", " Python \n\nDjango\npython2\nDjango"],
          ["matchSummary", "  Backend developer.  "],
        ]),
      ),
    ).toEqual({
      matchSkills: ["Python", "Django", "python2"],
      matchSummary: "Backend developer.",
      experienceYears: null,
    });
  });

  it("allows an empty profile", () => {
    expect(parseMatchProfile(form([]))).toEqual({ matchSkills: [], matchSummary: "", experienceYears: null });
  });

  it("cuts skills, their length and the summary to a safe size", () => {
    const skills = Array.from({ length: 80 }, (_, i) => `skill${i}`).join("\n");
    const parsed = parseMatchProfile(
      form([
        ["matchSkills", `${"x".repeat(200)}\n${skills}`],
        ["matchSummary", "y".repeat(5000)],
      ]),
    );
    expect(parsed.matchSkills).toHaveLength(50);
    expect(parsed.matchSkills[0]).toHaveLength(50);
    expect(parsed.matchSummary).toHaveLength(MATCH_SUMMARY_MAX);
  });

  it("ignores any other field, such as contact details", () => {
    expect(Object.keys(parseMatchProfile(form([["email", "me@example.com"], ["phone", "0812"]])))).toEqual([
      "matchSkills",
      "matchSummary",
      "experienceYears",
    ]);
  });
});

it("parseMatchProfile reads whole years of experience and refuses anything else", () => {
  const years = (value: string) => parseMatchProfile(form([["experienceYears", value]])).experienceYears;
  expect(years("0")).toBe(0);
  expect(years(" 3 ")).toBe(3);
  expect(years("")).toBeNull();
  for (const bad of ["-1", "2.5", "99", "two"]) expect(() => years(bad)).toThrow("Invalid experience");
});
