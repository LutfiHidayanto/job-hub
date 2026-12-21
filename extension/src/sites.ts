/**
 * Dedicated readers for JobStreet and LinkedIn job pages (the tab the user has open, nothing else).
 * Written from the sites' known markup, which changes often: each field tries several selectors,
 * and a miss leaves the field to the generic JSON-LD/meta reading.
 */

import type { JobDraft } from "../../web/src/lib/job-page";

type Fields = Partial<Pick<JobDraft, "title" | "company" | "location" | "salaryRaw" | "description">>;
type Selectors = Record<keyof Fields, string[]>;

const JOBSTREET: Selectors = {
  title: ['[data-automation="job-detail-title"]', "h1"],
  company: ['[data-automation="advertiser-name"]'],
  location: ['[data-automation="job-detail-location"]'],
  salaryRaw: ['[data-automation="job-detail-salary"]'],
  description: ['[data-automation="jobAdDetails"]'],
};

const LINKEDIN: Selectors = {
  title: [
    ".job-details-jobs-unified-top-card__job-title h1",
    ".job-details-jobs-unified-top-card__job-title",
    "h1.top-card-layout__title",
    "h1",
  ],
  company: [
    ".job-details-jobs-unified-top-card__company-name",
    ".topcard__org-name-link",
    ".top-card-layout__card a[href*='/company/']",
  ],
  location: [
    ".job-details-jobs-unified-top-card__primary-description-container .tvm__text",
    ".topcard__flavor--bullet",
  ],
  salaryRaw: [".job-details-fit-level-preferences button", ".salary"],
  description: ["#job-details", ".jobs-description__content", ".show-more-less-html__markup"],
};

const clean = (text: string | null | undefined) => (text ?? "").replace(/\s+/g, " ").trim();

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", nbsp: " " };

// Block tags become spaces, so list items don't run together.
const textOf = (node: Element | null, name: string) =>
  name === "description"
    ? (node?.innerHTML ?? "").replace(/<\/?(p|br|li|ul|ol|div|h\d)\b[^>]*>/gi, " ").replace(/<[^>]*>/g, "").replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (_, e: string) => ENTITIES[e])
    : node?.textContent;

function read(doc: Document, selectors: Selectors): Fields {
  const fields: Fields = {};
  for (const [name, list] of Object.entries(selectors) as [keyof Fields, string[]][]) {
    for (const selector of list) {
      const text = clean(textOf(doc.querySelector(selector), name));
      if (text) {
        fields[name] = name === "description" ? text.slice(0, 500) : text;
        break;
      }
    }
  }
  return fields;
}

/** What the page's own markup gives for a known site, or nothing for any other address. */
export function readSite(doc: Document, url: string): Fields {
  const host = URL.parse(url)?.hostname.replace(/^www\./, "") ?? "";
  if (host === "jobstreet.com" || host.endsWith(".jobstreet.com") || host.endsWith("jobstreet.co.id")) {
    return read(doc, JOBSTREET);
  }
  if (host === "linkedin.com" || host.endsWith(".linkedin.com")) return read(doc, LINKEDIN);
  return {};
}
