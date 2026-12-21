import { describe, expect, it } from "vitest";

import {
  educationFromLines,
  educationToLines,
  EMPTY_PROFILE,
  experienceFromLines,
  experienceToLines,
  exportProfile,
  importProfile,
  parseProfile,
  stackFromText,
  stackToText,
  type Profile,
} from "./profile";

const profile: Profile = {
  fullName: "Test Person",
  email: "test@example.com",
  phone: "+62 812 0000 0000",
  city: "Yogyakarta",
  github: "https://github.com/test",
  linkedin: "https://www.linkedin.com/in/test",
  portfolio: "https://test.example.com/",
  summary: "Fresh graduate who builds web apps.",
  stack: ["TypeScript", "Python", "PostgreSQL"],
  education: [{ school: "Universitas Contoh", degree: "S1", field: "Informatika", gpa: "3.70", start: "2022", end: "2026" }],
  experience: [{ company: "Acme", role: "Intern", start: "2025-06", end: "2025-09", summary: "Built an internal dashboard." }],
};

describe("export and import", () => {
  it("round-trips a profile exactly", () => {
    expect(importProfile(exportProfile(profile))).toEqual(profile);
  });

  it("round-trips an empty profile", () => {
    expect(importProfile(exportProfile(EMPTY_PROFILE))).toEqual(EMPTY_PROFILE);
  });

  it.each([["nope", "valid JSON"], ["[]", "Not a profile"], ["null", "Not a profile"], ['{"email":"x"}', "email"], ['{"github":"javascript:alert(1)"}', "GitHub"]])(
    "refuses %j",
    (json, message) => {
      expect(() => importProfile(json)).toThrow(message);
    },
  );
});

describe("parseProfile", () => {
  it("drops unknown fields, trims and cuts to length", () => {
    const parsed = parseProfile({ fullName: "  A  ", extra: "x", summary: "s".repeat(2000), stack: [" a ", "", 5], education: [{ school: "" }], experience: "no" });
    expect(parsed).toMatchObject({ fullName: "A", stack: ["a"], education: [], experience: [] });
    expect(parsed.summary).toHaveLength(1000);
    expect(parsed).not.toHaveProperty("extra");
  });

  it("limits the number of rows", () => {
    const many = Array.from({ length: 30 }, (_, i) => ({ company: `C${i}` }));
    expect(parseProfile({ experience: many }).experience).toHaveLength(20);
  });
});

describe("one-line forms for the options page", () => {
  it("round-trips education", () => {
    expect(educationFromLines(educationToLines(profile.education))).toEqual(profile.education);
  });

  it("round-trips experience, including a summary with a bar in it", () => {
    const rows = [{ company: "Acme", role: "Dev", start: "2024", end: "2025", summary: "APIs | CI" }];
    expect(experienceFromLines(experienceToLines(rows))).toEqual(rows);
    expect(experienceFromLines(experienceToLines(profile.experience))).toEqual(profile.experience);
  });

  it("accepts short lines and blank lines", () => {
    expect(educationFromLines("\nUniv A | S1\n\n")).toEqual([{ school: "Univ A", degree: "S1", field: "", gpa: "", start: "", end: "" }]);
  });

  it("round-trips the stack as comma or line separated text", () => {
    expect(stackFromText(stackToText(profile.stack))).toEqual(profile.stack);
    expect(stackFromText("a\n b ,, c")).toEqual(["a", "b", "c"]);
  });
});
