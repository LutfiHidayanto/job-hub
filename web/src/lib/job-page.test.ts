import { describe, expect, it, vi } from "vitest";

import { parseJobPage } from "./job-page";

const ld = (data: unknown) => `<script type="application/ld+json">${JSON.stringify(data)}</script>`;

const posting = {
  "@type": "JobPosting",
  title: "Backend Developer &amp; Ops",
  hiringOrganization: { "@type": "Organization", name: "Acme" },
  jobLocation: [{ address: { addressLocality: "Jakarta", addressCountry: { name: "Indonesia" } } }],
  baseSalary: { currency: "IDR", value: { minValue: 8000000, maxValue: 10000000, unitText: "MONTH" } },
  datePosted: "2026-12-01",
  // 20:00 UTC is already the next day in Jakarta.
  validThrough: "2026-12-31T20:00:00Z",
  description: "&lt;p&gt;Build &amp;amp; run &lt;b&gt;APIs&lt;/b&gt;.&lt;/p&gt;",
};

describe("parseJobPage", () => {
  it("reads a JobPosting", () => {
    expect(parseJobPage(ld(posting))).toEqual({
      title: "Backend Developer & Ops",
      company: "Acme",
      location: "Jakarta, Indonesia",
      remote: false,
      salaryRaw: "IDR 8000000 - 10000000 / MONTH",
      postedAt: "2026-12-01",
      deadline: "2027-01-01",
      description: "Build & run APIs.",
    });
  });

  it.each([
    ["an array", [{ "@type": "BreadcrumbList" }, posting]],
    ["@graph", { "@graph": [{ "@type": "WebPage" }, posting] }],
    ["a list of types", { ...posting, "@type": ["JobPosting", "Thing"] }],
  ])("finds the posting inside %s", (_name, data) => {
    expect(parseJobPage(ld(data)).company).toBe("Acme");
  });

  it("keeps the written day when a time has no zone", () => {
    vi.stubEnv("TZ", "UTC");
    expect(parseJobPage(ld({ ...posting, validThrough: "2026-12-31T23:59:59" })).deadline).toBe("2026-12-31");
    vi.unstubAllEnvs();
  });

  it("accepts salary and address given as plain values", () => {
    const parsed = parseJobPage(
      ld({ ...posting, baseSalary: 9000000, jobLocation: { address: "Jakarta" } }),
    );
    expect([parsed.salaryRaw, parsed.location]).toEqual(["9000000", "Jakarta"]);
  });

  it("shows where remote applicants may live when there is no office", () => {
    const countries = ["Brazil", "Chile", "Peru", "Mexico", "Cuba", "Haiti", "Panama"].map((name) => ({
      "@type": "Country",
      name,
    }));
    const remote = { ...posting, jobLocation: undefined };
    const parsed = parseJobPage(
      ld({ ...remote, jobLocationType: "TELECOMMUTE", applicantLocationRequirements: countries }),
    );
    expect(parsed.location).toBe("Eligible: Brazil, Chile, Peru, Mexico, Cuba +2 more");
    expect(parseJobPage(ld({ ...remote, applicantLocationRequirements: { name: "Indonesia" } })).location).toBe(
      "Eligible: Indonesia",
    );
    // An office, when there is one, comes first.
    expect(parseJobPage(ld({ ...posting, applicantLocationRequirements: countries })).location).toBe("Jakarta, Indonesia");
  });

  it("decodes text that a site escaped twice", () => {
    expect(parseJobPage(ld({ ...posting, title: "Engineer &amp;#8211; Auth" })).title).toBe("Engineer – Auth");
  });

  it("accepts an organization given as text, and remote jobs", () => {
    const parsed = parseJobPage(
      ld({ ...posting, hiringOrganization: "Globex", jobLocationType: "TELECOMMUTE" }),
    );
    expect([parsed.company, parsed.remote]).toEqual(["Globex", true]);
  });

  it("falls back to og tags, skipping broken JSON-LD", () => {
    const parsed = parseJobPage(`
      <script type="application/ld+json">{oops</script>
      <meta content="QA Engineer &#8211; Globex" property="og:title">
      <meta property='og:description' content='Test things'>
      <title>Ignored</title>`);
    expect(parsed).toMatchObject({
      title: "QA Engineer – Globex",
      company: "",
      description: "Test things",
    });
  });

  it("uses the page title last, and survives a bad date", () => {
    expect(parseJobPage("<title> Data Analyst </title>").title).toBe("Data Analyst");
    expect(parseJobPage(ld({ ...posting, validThrough: "soon", datePosted: 5 }))).toMatchObject({
      deadline: "",
      postedAt: "",
    });
  });
});
