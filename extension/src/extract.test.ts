import { readFileSync } from "node:fs";
import { parseHTML } from "linkedom";
import { describe, expect, it } from "vitest";

import { parseJobPage } from "../../web/src/lib/job-page";
import { extractClip, snapshot } from "./extract";

const html = (name: string) => readFileSync(`src/fixtures/${name}.html`, "utf8");
const doc = (name: string) => parseHTML(html(name)).document as unknown as Document;
const URL = "https://jobs.example.com/1";
const nothing = { title: "", company: "", location: "", remote: false, salaryRaw: "", postedAt: "", deadline: "", description: "" };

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

describe("known sites", () => {
  it("reads a JobStreet job page", () => {
    expect(extractClip(doc("jobstreet-job"), "https://id.jobstreet.com/job/123")).toMatchObject({
      title: "Junior Web Developer",
      company: "PT Gamma Teknologi",
      location: "Jakarta Selatan, Jakarta Raya",
      salaryRaw: "Rp 6.000.000 – Rp 8.000.000 per month",
      description: "Build and maintain internal web apps. R&D tools React Node.js",
      track: "",
    });
  });

  it("reads a LinkedIn job page and prefers it over the messy page title", () => {
    expect(extractClip(doc("linkedin-job"), "https://www.linkedin.com/jobs/view/456")).toMatchObject({
      title: "Data Analyst",
      company: "Delta Analytics",
      location: "Bandung, West Java, Indonesia",
      description: "About the job: SQL, dashboards and reports.",
    });
  });

  it("falls back to the generic reading when the markup has changed", () => {
    const clip = extractClip(doc("jobstreet-job"), "https://id.jobstreet.com/job/123");
    const changed = parseHTML("<html><head><title>Old title</title></head><body><h2>x</h2></body></html>").document as unknown as Document;
    expect(extractClip(changed, "https://id.jobstreet.com/job/123")).toMatchObject({ ...nothing, title: "Old title", url: "https://id.jobstreet.com/job/123", track: "" });
    expect(clip.title).toBe("Junior Web Developer");
  });

  it("does not use the site readers on other addresses", () => {
    expect(extractClip(doc("jobstreet-job"), "https://jobs.example.com/1").company).toBe("");
    expect(extractClip(doc("linkedin-job"), "https://notlinkedin.com/1").company).toBe("");
    expect(extractClip(doc("linkedin-job"), "https://linkedin.com.evil.test/1").company).toBe("");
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
