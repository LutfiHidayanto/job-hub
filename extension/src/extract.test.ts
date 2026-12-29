import { readFileSync } from "node:fs";
import { parseHTML } from "linkedom";
import { describe, expect, it } from "vitest";

import { parseJobPage } from "../../web/src/lib/job-page";
import { extractClip, snapshot } from "./extract";
import { cleanUrl, postedFromText, readList, readSite } from "./sites";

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
      track: "id_private",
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
    expect(extractClip(changed, "https://id.jobstreet.com/job/123")).toMatchObject({ ...nothing, title: "Old title", url: "https://id.jobstreet.com/job/123", track: "id_private" });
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

describe("results pages", () => {
  it("lists each JobStreet card once, with tracking left off the address", () => {
    expect(readList(doc("jobstreet-results"), "https://id.jobstreet.com/web-developer-jobs", new Date(2026, 11, 21))).toEqual([
      { url: "https://id.jobstreet.com/job/100001", title: "Web Developer", company: "PT Alpha", location: "Jakarta Raya", postedAt: "2026-12-17" },
      { url: "https://id.jobstreet.com/job/100002", title: "QA Engineer", company: "Beta Corp", location: "Bandung", postedAt: "" },
    ]);
  });

  it("lists LinkedIn cards", () => {
    expect(readList(doc("linkedin-results"), "https://www.linkedin.com/jobs/search/?keywords=x", new Date(2026, 11, 21))).toEqual([
      { url: "https://www.linkedin.com/jobs/view/3000001/", title: "Data Analyst", company: "Delta Analytics", location: "Bandung, West Java, Indonesia (Hybrid)", postedAt: "2026-12-18" },
      { url: "https://www.linkedin.com/jobs/view/3000002/", title: "Backend Engineer", company: "Epsilon", location: "Jakarta, Indonesia", postedAt: "2026-12-14" },
    ]);
  });

  it("reads a LinkedIn title once when the page repeats it for screen readers", () => {
    const page = parseHTML(`<html><body><li data-occludable-job-id="1"><a class="job-card-list__title--link" href="/jobs/view/1/">
      <span aria-hidden="true">Data Analyst</span><span class="visually-hidden">Data Analyst with verification</span></a>
      <div class="artdeco-entity-lockup__subtitle">Delta</div></li></body></html>`).document as unknown as Document;
    expect(readList(page, "https://www.linkedin.com/jobs/search/").map((job) => job.title)).toEqual(["Data Analyst"]);
  });

  it("lists nothing on other sites or on a page with no cards", () => {
    expect(readList(doc("jobstreet-results"), "https://jobs.example.com/")).toEqual([]);
    expect(readList(doc("bare"), "https://id.jobstreet.com/x")).toEqual([]);
  });

  it("offers nothing on a single job's page, whatever similar jobs it lists", () => {
    expect(readList(doc("linkedin-results"), "https://www.linkedin.com/jobs/view/3000001/")).toEqual([]);
    expect(readList(doc("jobstreet-results"), "https://id.jobstreet.com/id/job/96281918")).toEqual([]);
  });

  it("stops at 100 jobs", () => {
    const cards = Array.from({ length: 130 }, (_, i) => `<article data-automation="normalJob"><a data-automation="jobTitle" href="/job/${i}">T${i}</a><a data-automation="jobCompany">C</a></article>`).join("");
    const many = parseHTML(`<html><body>${cards}</body></html>`).document as unknown as Document;
    expect(readList(many, "https://id.jobstreet.com/x")).toHaveLength(100);
  });
});

describe("cleanUrl", () => {
  it.each([
    ["https://id.jobstreet.com/id/job/96281918?type=standard&ref=x#sol=abc", "https://id.jobstreet.com/id/job/96281918"],
    ["https://www.linkedin.com/jobs/view/3000001/?trk=x", "https://www.linkedin.com/jobs/view/3000001/"],
    ["https://www.linkedin.com/jobs/search/?currentJobId=3000002&keywords=dev", "https://www.linkedin.com/jobs/view/3000002/"],
    ["https://jobs.example.com/1?utm=a#x", "https://jobs.example.com/1?utm=a#x"],
    ["https://id.jobstreet.com/id/software-jobs?jobId=96521596&type=standard", "https://id.jobstreet.com/id/job/96521596"],
    ["https://id.jobstreet.com/software-jobs?jobId=96521596", "https://id.jobstreet.com/job/96521596"],
    ["https://id.jobstreet.com/id/software-jobs?jobId=evil&type=x", "https://id.jobstreet.com/id/software-jobs"],
    ["not a url", "not a url"],
  ])("turns %s into %s", (url, clean) => {
    expect(cleanUrl(url)).toBe(clean);
  });

  it("is applied to a clip's address", () => {
    expect(extractClip(doc("jobstreet-job"), "https://id.jobstreet.com/id/job/1?ref=x#y").url).toBe("https://id.jobstreet.com/id/job/1");
  });
});

describe("posted date from the page's age text", () => {
  const now = new Date(2026, 11, 21, 15, 0);
  it.each([
    ["Diposting 18 hari yang lalu", "2026-12-03"],
    ["Diposting 8 jam yang lalu", "2026-12-21"],
    ["Diposting 2 minggu yang lalu", "2026-12-07"],
    ["2 days ago", "2026-12-19"],
    ["Reposted 1 week ago", "2026-12-14"],
    ["Diposting 5 menit yang lalu", "2026-12-21"],
    ["Diposting 1 bulan yang lalu", "2026-11-21"],
    ["Diposting 30+ hari yang lalu", "2026-11-21"],
    ["30+ days ago", "2026-11-21"],
    ["Posted 3d ago", "2026-12-18"],
    ["11h ago", "2026-12-21"],
    ["1mo ago", "2026-11-21"],
    ["Diposting sehari yang lalu", "2026-12-20"],
    ["seminggu yang lalu", "2026-12-14"],
    ["1 tahun yang lalu", "2025-12-21"],
    ["Aktif merespons lamaran", ""],
    ["", ""],
  ])("reads %j as %j", (text, date) => {
    expect(postedFromText(text, now)).toBe(date);
  });

  it("fills the posted date on JobStreet and LinkedIn pages, and leaves it blank when the page has no age", () => {
    expect(readSite(doc("jobstreet-job"), "https://id.jobstreet.com/id/job/1", now).postedAt).toBe("2026-12-17");
    expect(readSite(doc("linkedin-job"), "https://www.linkedin.com/jobs/view/1", now).postedAt).toBe("2026-12-19");
    expect(readSite(doc("bare"), "https://id.jobstreet.com/id/job/1", now).postedAt).toBeUndefined();
  });

  it("reads the open job's age in a JobStreet split view, not the first card's", () => {
    const page = parseHTML(`<html><body>
      <article data-automation="normalJob"><a data-automation="jobTitle" href="/job/1">A</a><span>25 hari yang lalu</span></article>
      <div><h1 data-automation="job-detail-title">B</h1><span>Diposting 1 hari yang lalu</span></div></body></html>`);
    const split = page.document as unknown as Document;
    expect(readSite(split, "https://id.jobstreet.com/id/dev-jobs?jobId=2", now).postedAt).toBe("2026-12-20");
  });

  it("takes a LinkedIn pill as the salary only when it has a figure", () => {
    const pills = (...texts: string[]) =>
      readSite(
        parseHTML(`<html><body><div class="job-details-fit-level-preferences">${texts.map((t) => `<button>${t}</button>`).join("")}</div></body></html>`)
          .document as unknown as Document,
        "https://www.linkedin.com/jobs/view/1",
        now,
      ).salaryRaw;
    expect(pills("Remote", "Full-time")).toBeUndefined();
    expect(pills("IDR 8M/yr - IDR 12M/yr", "Remote")).toBe("IDR 8M/yr - IDR 12M/yr");
    expect(pills("Remote", "$50K/yr")).toBe("$50K/yr");
  });

  it("prefers a date the page gives outright over the age text", () => {
    expect(extractClip(doc("json-ld"), "https://id.jobstreet.com/id/job/1").postedAt).toBe("2026-12-10");
  });

  it("defaults JobStreet and LinkedIn to the private track, unless the page says remote", () => {
    expect(extractClip(doc("linkedin-job"), "https://www.linkedin.com/jobs/view/1").track).toBe("id_private");
    expect(extractClip(doc("json-ld"), "https://id.jobstreet.com/id/job/1").track).toBe("remote");
    expect(extractClip(doc("bare"), "https://jobs.example.com/1").track).toBe("");
  });
});
