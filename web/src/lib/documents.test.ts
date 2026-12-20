import { describe, expect, it } from "vitest";

import { isExpired, parseDocumentForm } from "./documents";

function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  const all = { docName: "SKCK", category: "General", status: "ready", ...fields };
  for (const [name, value] of Object.entries(all)) data.set(name, value);
  return data;
}

describe("parseDocumentForm", () => {
  it("reads every field", () => {
    expect(
      parseDocumentForm(
        form({ docName: " SKCK ", expiryDate: "2027-06-30", localNote: " D:\\docs\\skck " }),
      ),
    ).toEqual({
      docName: "SKCK",
      category: "General",
      status: "ready",
      expiryDate: "2027-06-30",
      localNote: "D:\\docs\\skck",
    });
  });

  it("stores empty date and note as null", () => {
    const parsed = parseDocumentForm(form({ expiryDate: "", localNote: "  " }));
    expect([parsed.expiryDate, parsed.localNote]).toEqual([null, null]);
  });

  it("cuts long text", () => {
    const parsed = parseDocumentForm(form({ docName: "a".repeat(300), localNote: "b".repeat(900) }));
    expect(parsed.docName).toHaveLength(100);
    expect(parsed.localNote).toHaveLength(500);
  });

  it.each([
    [{ docName: " " }, "Invalid name"],
    [{ category: "Other" }, "Invalid category"],
    [{ status: "toString" }, "Invalid status"],
    [{ expiryDate: "2027-02-30" }, "Invalid date"],
    [{ expiryDate: "0027-06-30" }, "Invalid date"],
  ])("refuses %j", (fields, message) => {
    expect(() => parseDocumentForm(form(fields))).toThrow(message);
  });
});

describe("isExpired", () => {
  // 18:00 UTC on 30 June is already 1 July in Jakarta.
  const now = new Date("2027-06-30T18:00:00Z");

  it.each([
    ["2027-06-30", true],
    ["2027-07-01", false],
    [null, false],
  ])("%s -> %s", (date, expired) => {
    expect(isExpired(date, now)).toBe(expired);
  });
});
