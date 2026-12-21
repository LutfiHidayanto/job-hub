import { readFileSync } from "node:fs";
import { parseHTML } from "linkedom";
import { describe, expect, it } from "vitest";

import { parseJobPage } from "../../web/src/lib/job-page";
import { extractClip, snapshot } from "./extract";

const html = (name: string) => readFileSync(`src/fixtures/${name}.html`, "utf8");
const doc = (name: string) => parseHTML(html(name)).document as unknown as Document;
const URL = "https://jobs.example.com/1";

describe("extractClip", () => {
  it.each(["json-ld", "meta-only", "bare"])("gives the same draft as Quick Add for %s", (name) => {
    const { url, track, ...draft } = extractClip(doc(name), URL);
    expect(draft).toEqual(parseJobPage(html(name)));
    expect(url).toBe(URL);
    expect(track).toBe(draft.remote ? "remote" : "");
  });

  it("reads a full JSON-LD posting", () => {
    expect(extractClip(doc("json-ld"), URL)).toMatchObject({
      title: "Backend Engineer",
      company: "Acme",
      remote: true,
      track: "remote",
      deadline: "2027-01-31",
      postedAt: "2026-12-10",
      description: "Build APIs with Python & Postgres.",
    });
  });

  it("falls back to meta tags when the JSON-LD is broken, leaving the track open", () => {
    expect(extractClip(doc("meta-only"), URL)).toMatchObject({
      title: "QA Engineer",
      description: "Test web apps in Jakarta.",
      track: "",
    });
  });

  it("still gives a draft with the page title when nothing is structured", () => {
    expect(extractClip(doc("bare"), URL)).toMatchObject({ title: "Some page", company: "", track: "" });
  });
});

describe("snapshot", () => {
  it("leaves the page body out", () => {
    const text = snapshot(doc("json-ld"));
    expect(text).not.toContain("Test Person");
    expect(text).not.toContain("Body text");
    expect(text).toContain("JobPosting");
  });
});
