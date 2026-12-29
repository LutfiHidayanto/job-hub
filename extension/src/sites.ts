/**
 * Dedicated readers for JobStreet and LinkedIn job pages (the tab the user has open, nothing else).
 * Written from the sites' known markup, which changes often: each field tries several selectors,
 * and a miss leaves the field to the generic JSON-LD/meta reading.
 */

import type { JobDraft } from "../../web/src/lib/job-page";

type Fields = Partial<Pick<JobDraft, "title" | "company" | "location" | "salaryRaw" | "description" | "postedAt">>;
type Selectors = Record<Exclude<keyof Fields, "postedAt">, string[]>;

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

const UNIT_DAYS: [RegExp, number][] = [
  [/^(hari|d)/i, 1],
  [/^(menit|minute|jam|h)/i, 0],
  [/^(minggu|w)/i, 7],
  [/^(bulan|mo)/i, 30],
  [/^(tahun|y)/i, 365],
];

// A count ("30+ days", "3d") or the Indonesian "se-" for one ("sehari", "seminggu").
const AGE =
  /(?:(\d+)\+?\s*|\bse)(menit|minute|jam|hour|hari|day|minggu|week|bulan|month|tahun|year|mo|[hdwy])s?\s*(?:yang\s+lalu|ago)/i;

/** "Diposting 18 hari yang lalu" or "2 days ago" as a YYYY-MM-DD date, or "" when it isn't such a text. */
export function postedFromText(text: string, now = new Date()): string {
  const match = AGE.exec(text);
  if (!match) return "";
  const days = Number(match[1] ?? 1) * (UNIT_DAYS.find(([unit]) => unit.test(match[2]))?.[1] ?? 0);
  const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - days);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// The age line has no stable attribute on JobStreet, so it is found by its words.
function postedOn(doc: Document, selector: string, now: Date, outside?: string): string {
  for (const node of doc.querySelectorAll(selector)) {
    if (outside && node.closest(outside)) continue;
    const text = clean(node.textContent);
    if (text.length < 80) {
      const date = postedFromText(text, now);
      if (date) return date;
    }
  }
  return "";
}

function read(doc: Document, selectors: Selectors): Fields {
  const fields: Fields = {};
  for (const [name, list] of Object.entries(selectors) as [keyof Fields, string[]][]) {
    for (const selector of list) {
      // LinkedIn shows pay among pills like "Remote": only one with a figure is a salary.
      const node =
        name === "salaryRaw"
          ? (Array.from(doc.querySelectorAll(selector)).find((el) => /\d/.test(el.textContent ?? "")) ?? null)
          : doc.querySelector(selector);
      const text = clean(textOf(node, name));
      if (text) {
        fields[name] = name === "description" ? text.slice(0, 500) : text;
        break;
      }
    }
  }
  return fields;
}

const isJobStreet = (host: string) =>
  host === "jobstreet.com" || host.endsWith(".jobstreet.com") || host === "jobstreet.co.id" || host.endsWith(".jobstreet.co.id");
export const isKnownBoard = (url: string) => {
  const host = URL.parse(url)?.hostname.replace(/^www\./, "") ?? "";
  return isJobStreet(host) || isLinkedIn(host);
};
const isLinkedIn = (host: string) => host === "linkedin.com" || host.endsWith(".linkedin.com");

/** A known site's job address without its tracking parameters (they differ on every visit). */
export function cleanUrl(url: string): string {
  const parsed = URL.parse(url);
  if (!parsed) return url;
  const host = parsed.hostname.replace(/^www\./, "");
  if (!isJobStreet(host) && !isLinkedIn(host)) return url;
  // LinkedIn's search page names the open job in `currentJobId`: keep that as the job's own address.
  // JobStreet's split view names the open job in `jobId`, with the search page as the address.
  const opened = parsed.searchParams.get("jobId");
  if (isJobStreet(host) && opened && /^\d+$/.test(opened)) {
    return `${parsed.origin}${parsed.pathname.startsWith("/id/") ? "/id" : ""}/job/${opened}`;
  }
  const open = parsed.searchParams.get("currentJobId");
  if (isLinkedIn(host) && open && /^\d+$/.test(open)) return `${parsed.origin}/jobs/view/${open}/`;
  parsed.search = "";
  parsed.hash = "";
  return parsed.href;
}

const withPosted = (fields: Fields, postedAt: string): Fields => (postedAt ? { ...fields, postedAt } : fields);

/** What the page's own markup gives for a known site, or nothing for any other address. */
export function readSite(doc: Document, url: string, now = new Date()): Fields {
  const host = URL.parse(url)?.hostname.replace(/^www\./, "") ?? "";
  if (isJobStreet(host)) return withPosted(read(doc, JOBSTREET), postedOn(doc, "span", now, JOBSTREET_CARDS.card));
  if (isLinkedIn(host)) {
    return withPosted(read(doc, LINKEDIN), postedOn(doc, ".job-details-jobs-unified-top-card__primary-description-container span, .posted-time-ago__text", now));
  }
  return {};
}

export type Listed = { url: string; title: string; company: string; location: string; postedAt: string };

type Cards = { card: string; link: string; title: string[]; company: string[]; location: string[] };

const JOBSTREET_CARDS: Cards = {
  card: 'article[data-automation="normalJob"], [data-automation="job-card"]',
  link: 'a[data-automation="jobTitle"], a[href*="/job/"]',
  title: ['a[data-automation="jobTitle"]'],
  company: ['[data-automation="jobCompany"]'],
  location: ['[data-automation="jobLocation"]'],
};

const LINKEDIN_CARDS: Cards = {
  card: "li[data-occludable-job-id], .job-card-container, .base-card",
  link: 'a[href*="/jobs/view/"]',
  // The link repeats its title for screen readers.
  title: ['.job-card-list__title--link span[aria-hidden="true"]', ".job-card-list__title--link", ".job-card-list__title", ".base-search-card__title"],
  company: [".artdeco-entity-lockup__subtitle", ".base-search-card__subtitle"],
  location: [".job-card-container__metadata-wrapper li", ".artdeco-entity-lockup__caption", ".job-search-card__location"],
};

export const MAX_LISTED = 100;

const first = (card: Element, selectors: string[]) => {
  for (const selector of selectors) {
    const text = clean(card.querySelector(selector)?.textContent);
    if (text) return text;
  }
  return "";
};

// A card shows its age as text ("4 hari yang lalu"), or LinkedIn's <time datetime>.
function cardDate(card: Element, now: Date): string {
  const stamp = /^\d{4}-\d{2}-\d{2}/.exec(card.querySelector("time")?.getAttribute("datetime") ?? "")?.[0];
  return stamp ?? postedOn(card as unknown as Document, "span, time", now);
}

/** Every job card on a results page, as it is on screen. Nothing is scrolled, opened or fetched. */
export function readList(doc: Document, url: string, now = new Date()): Listed[] {
  const host = URL.parse(url)?.hostname.replace(/^www\./, "") ?? "";
  const linkedin = isLinkedIn(host);
  const jobstreet = isJobStreet(host);
  if (!linkedin && !jobstreet) return [];
  // A single job's page also lists similar jobs: those are not what the user is saving.
  const path = URL.parse(url)?.pathname ?? "";
  if ((linkedin && path.startsWith("/jobs/view/")) || (jobstreet && /\/job\/\d+/.test(path))) return [];
  const cards = linkedin ? LINKEDIN_CARDS : JOBSTREET_CARDS;

  const found = new Map<string, Listed>();
  for (const card of doc.querySelectorAll(cards.card)) {
    const href = card.querySelector(cards.link)?.getAttribute("href");
    const address = href ? URL.parse(href, url) : null;
    const title = first(card, cards.title);
    const company = first(card, cards.company);
    if (!address || !title || !company) continue;
    // Tracking parameters differ on every view of the same job.
    address.search = "";
    address.hash = "";
    if (found.has(address.href)) continue; // the same job shown twice: the first card wins
    const postedAt = cardDate(card, now);
    found.set(address.href, { url: address.href, title, company, location: first(card, cards.location), postedAt });
    if (found.size >= MAX_LISTED) break;
  }
  return [...found.values()];
}
