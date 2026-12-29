import { describe, expect, it } from "vitest";

import { canonicalSkill } from "./skills";

describe("canonicalSkill", () => {
  it.each([
    [" golang ", "Go"],
    ["Go (Golang)", "Go"],
    ["Amazon Web Services (AWS)", "AWS"],
    ["COBOL (mainframe)", "COBOL (mainframe)"],
    ["", ""],
  ])("spells %j as %j", (name, skill) => {
    expect(canonicalSkill(name)).toBe(skill);
  });
});
