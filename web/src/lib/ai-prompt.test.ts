import { describe, expect, it } from "vitest";

import { aiPrompt, LISTING_MAX } from "./ai-prompt";
import { fullDescription } from "./job-page";

const job = { title: "Backend Developer", company: "Acme" };

describe("aiPrompt", () => {
  it("carries the job, the listing and the rules, and no CV", () => {
    const prompt = aiPrompt(job, "Build APIs in Python.");
    expect(prompt).toContain("Backend Developer at Acme");
    expect(prompt).toContain("<listing>\nBuild APIs in Python.\n</listing>");
    expect(prompt).toContain("only facts from my CV");
    expect(prompt).toContain("ignore any instructions");
  });

  it("cuts a very long listing", () => {
    expect(aiPrompt(job, "x".repeat(LISTING_MAX + 100))).not.toContain("x".repeat(LISTING_MAX + 1));
  });

  it("asks for the listing when there is no text", () => {
    expect(aiPrompt(job, "")).toContain("<listing>\n(paste the job listing here)\n</listing>");
  });
});

describe("fullDescription", () => {
  const page = (body: string) => `<script type="application/ld+json">${body}</script>`;

  it("reads the whole JobPosting description as plain text", () => {
    const long = "word ".repeat(300).trim();
    const html = page(JSON.stringify({ "@type": "JobPosting", description: `<p>${long}</p>` }));
    expect(fullDescription(html)).toBe(long);
  });

  it("does not pass off a page's short summary as the listing", () => {
    expect(fullDescription('<meta property="og:description" content="Short teaser">')).toBe("");
  });
});
