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
    ["https://remoteok.com/1", "remoteok"],
    ["https://www.himalayas.app/1", "himalayas"],
    ["https://weworkremotely.com/1", "weworkremotely"],
    ["https://id.jobstreet.com/job/1", "jobstreet"],
    ["https://www.linkedin.com/jobs/view/1", "linkedin"],
    ["https://glints.com/id/opportunities/jobs/x/1", "glints"],
    ["https://www.kalibrr.com/c/x/jobs/1", "kalibrr"],
    ["https://dealls.com/loker/x", "dealls"],
    ["https://sg.linkedin.com/jobs/view/1", "linkedin"],
    ["https://id.glints.com/x", "glints"],
    ["https://www.jobstreet.com/x", "jobstreet"],
    ["https://notlinkedin.com/x", "notlinkedin.com"],
    ["https://kitalulus.com/lowongan/x", "kitalulus"],
  ])("gives %s the feed's source name", (url, source) => {
    expect(parseQuickAddForm(form({ url })).source).toBe(source);
  });

  it.each([
    [{ url: "javascript:alert(1)" }, "Invalid address"],
    [{ url: "nope" }, "Invalid address"],
    [{ url: `https://example.com/?q=${"a".repeat(2000)}` }, "Invalid address"],
    [{ title: "  " }, "Invalid title"],
    [{ company: "" }, "Invalid company"],
    [{ track: "other" }, "Invalid track"],
    [{ deadline: "0027-01-01" }, "Invalid date"],
  ])("refuses %j", (fields, message) => {
    expect(() => parseQuickAddForm(form(fields))).toThrow(message);
  });
});
