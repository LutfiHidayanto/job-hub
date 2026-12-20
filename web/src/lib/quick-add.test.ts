import { describe, expect, it } from "vitest";

import { parseQuickAddForm } from "./quick-add";

function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  const all = {
    url: "https://jobs.example.com/1",
    title: "QA",
    company: "Acme",
    track: "remote",
    ...fields,
  };
  for (const [name, value] of Object.entries(all)) data.set(name, value);
  return data;
}

describe("parseQuickAddForm", () => {
  it("reads the form and names the source after the site", () => {
    expect(
      parseQuickAddForm(form({ url: "https://www.example.com/j/1", deadline: "2027-01-31" })),
    ).toEqual({
      applyUrl: "https://www.example.com/j/1",
      source: "example.com",
      title: "QA",
      company: "Acme",
      track: "remote",
      location: null,
      salaryRaw: null,
      descriptionSnippet: null,
      postedAt: null,
      deadline: "2027-01-31",
    });
  });

  it.each([
    [{ url: "javascript:alert(1)" }, "Invalid address"],
    [{ url: "nope" }, "Invalid address"],
    [{ title: "  " }, "Invalid title"],
    [{ company: "" }, "Invalid company"],
    [{ track: "other" }, "Invalid track"],
    [{ deadline: "0027-01-01" }, "Invalid date"],
  ])("refuses %j", (fields, message) => {
    expect(() => parseQuickAddForm(form(fields))).toThrow(message);
  });
});
