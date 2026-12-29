import { describe, expect, it } from "vitest";

import { checkId, parseApplicationForm } from "./application";

function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries({ stageId: "2", ...fields })) data.set(name, value);
  return data;
}

describe("parseApplicationForm", () => {
  it("reads every field", () => {
    expect(
      parseApplicationForm(
        form({
          cvVersion: " backend v2 ",
          appliedAt: "2026-12-01",
          deadlineAt: "2026-12-31",
          nextActionDate: "2028-02-29",
          nextActionNote: "Send test",
          stageNotes: "line 1\r\nline 2",
          coverLetter: "Dear team,\nHello",
        }),
      ),
    ).toEqual({
      stageId: 2,
      cvVersion: "backend v2",
      appliedAt: "2026-12-01",
      deadlineAt: "2026-12-31",
      nextActionDate: "2028-02-29",
      nextActionNote: "Send test",
      stageNotes: "line 1\nline 2",
      coverLetter: "Dear team,\nHello",
    });
  });

  it("stores empty and missing fields as null", () => {
    expect(parseApplicationForm(form({ cvVersion: "  ", appliedAt: "" }))).toEqual({
      stageId: 2,
      cvVersion: null,
      appliedAt: null,
      deadlineAt: null,
      nextActionDate: null,
      nextActionNote: null,
      stageNotes: null,
      coverLetter: null,
    });
  });

  it.each(["2026-02-30", "2027-02-29", "31/12/2026", "2026-13-01", "soon"])("refuses date %s", (value) => {
    expect(() => parseApplicationForm(form({ deadlineAt: value }))).toThrow("Invalid date");
  });

  it("cuts long text", () => {
    const parsed = parseApplicationForm(
      form({ cvVersion: "a".repeat(500), stageNotes: "b".repeat(20_000), coverLetter: "c".repeat(20_000) }),
    );
    expect(parsed.cvVersion).toHaveLength(200);
    expect(parsed.stageNotes).toHaveLength(10_000);
    expect(parsed.coverLetter).toHaveLength(10_000);
  });

  it.each(["coverLetter", "stageNotes"] as const)("counts a line break in %s once, whether the browser posts LF or CRLF", (name) => {
    const letter = "line\r\n".repeat(3000) + "end";
    const parsed = parseApplicationForm(form({ [name]: letter }));
    expect(parsed[name]).toBe(("line\n".repeat(3000) + "end").slice(0, 10_000));
    expect(parsed[name]).toHaveLength(10_000);
    expect(parsed[name]).not.toContain("\r");
  });

  it.each(["", "0", "1.5", "x"])("refuses stage %j", (stageId) => {
    expect(() => parseApplicationForm(form({ stageId }))).toThrow("Invalid id");
  });
});

describe("checkId", () => {
  it.each([0, -1, 1.5, Number.NaN, 2 ** 31, "1"])("refuses %s", (id) => {
    expect(() => checkId(id as number)).toThrow("Invalid id");
  });

  it("accepts a positive integer", () => {
    expect(() => checkId(7)).not.toThrow();
  });
});
