/** Feed filters read from the URL, and the labels the table shows. */

import { CITIES } from "./cities";
import { canonicalSkill } from "./skills";

export const TABS = [
  { value: "", label: "All" },
  { value: "remote", label: "Remote" },
  { value: "id_private", label: "Private" },
  { value: "cpns_bumn", label: "CPNS-BUMN" },
] as const;

// Keep in step with SOURCE_NAMES in ingest/src/jobhub_ingest/discord.py.
export const SOURCE_NAMES: Record<string, string> = {
  himalayas: "Himalayas",
  jobicy: "Jobicy",
  remotive: "Remotive",
  remoteok: "Remote OK",
  weworkremotely: "We Work Remotely",
  glints: "Glints",
  kalibrr: "Kalibrr",
  dealls: "Dealls",
  kitalulus: "KitaLulus",
  linkedin: "LinkedIn",
};

/** Every board a job can come from: the scraped ones plus those only the extension saves from. */
export const FEED_SOURCES: Record<string, string> = { ...SOURCE_NAMES, jobstreet: "JobStreet" };

/** Where a remote job can be worked from; the choices in Settings. */
export const REGIONS: Record<string, string> = { global: "Global", apac: "APAC", id: "Indonesia" };

/** What the feed shows and filters by: REGIONS plus jobs tied to a place. */
export const FEED_REGIONS: Record<string, string> = { ...REGIONS, onsite: "Onsite / hybrid" };

export const LEVELS: Record<string, string> = {
  intern: "Intern",
  fresh_graduate: "Fresh graduate",
  junior: "Junior",
  mid: "Mid",
  senior: "Senior",
};

/** Keep in step with the categories in ingest/src/jobhub_ingest/extract.py. */
export const CATEGORIES: Record<string, string> = {
  fullstack: "Full-stack",
  backend: "Backend",
  frontend: "Frontend",
  mobile: "Mobile",
  data: "Data",
  ai_ml: "AI / ML",
  devops: "DevOps / Cloud",
  qa: "QA",
  it_support: "IT support / Network",
  security: "Security",
  analyst_product: "Analyst / Product",
  software: "Software (general)",
  other: "Other",
};

export const FRESH_FILTER: Record<string, string> = { yes: "Fresh graduates OK" };

export const WORK_MODES: Record<string, string> = { remote: "Remote", hybrid: "Hybrid", onsite: "Onsite" };
export const PAY_FILTER: Record<string, string> = { yes: "Salary shown" };
export const AGE_FILTER: Record<string, string> = { "3": "Last 3 days", "7": "Last 7 days", "14": "Last 14 days" };

/** Millions of rupiah a month, as typed: "7", "7.5" or "7,5". */
function millionsFilter(value: string): string {
  const text = value.replace(",", ".");
  return /^\d{1,3}(\.\d)?$/.test(text) && Number(text) > 0 ? text : "";
}

/** "3–5 years", or null when the listing did not say. */
export function formatExperience(min: number | null, max: number | null): string | null {
  if (min === null) return null;
  if (max !== null) return max === min ? `${min} ${min === 1 ? "year" : "years"}` : `${min}–${max} years`;
  if (min === 0) return "No experience needed";
  return `${min}+ ${min === 1 ? "year" : "years"}`;
}

/** "" is newest first; "match" puts the recommender's best jobs first. */
export const SORTS: Record<string, string> = { "": "Newest", match: "Best match" };

/** A match score is a 0-1 percentile across all jobs (see recsys/). */
export const STRONG_MATCH = 0.75;

export function matchLabel(score: number | null): "Strong" | "Maybe" | "Weak" | null {
  if (score === null) return null;
  if (score >= STRONG_MATCH) return "Strong";
  return score >= 0.4 ? "Maybe" : "Weak";
}

export const PAGE_LIMIT = 200;

export type SearchParams = Record<string, string | string[] | undefined>;

export type FeedFilters = {
  tab: string;
  q: string;
  source: string;
  region: string;
  level: string;
  sort: string;
  category: string;
  fresh: string;
  skill: string;
  city: string;
  mode: string;
  pay: string;
  minpay: string;
  days: string;
};

/** Unknown values become "", which means no filter. */
export function parseFilters(params: SearchParams): FeedFilters {
  const read = (key: string) => {
    const value = params[key];
    return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
  };
  const known = (key: string, options: Record<string, string>) => {
    const value = read(key);
    return Object.hasOwn(options, value) ? value : "";
  };
  const tab = read("tab");
  return {
    tab: TABS.some((t) => t.value === tab) ? tab : "",
    q: read("q").slice(0, 100),
    source: known("source", FEED_SOURCES),
    region: known("region", FEED_REGIONS),
    level: known("level", LEVELS),
    sort: known("sort", SORTS),
    category: known("category", CATEGORIES),
    fresh: known("fresh", FRESH_FILTER),
    skill: canonicalSkill(read("skill").slice(0, 50)),
    city: CITIES.includes(read("city")) ? read("city") : "",
    mode: known("mode", WORK_MODES),
    pay: known("pay", PAY_FILTER),
    minpay: millionsFilter(read("minpay")),
    days: known("days", AGE_FILTER),
  };
}

export function feedHref(filters: FeedFilters): string {
  const query = new URLSearchParams(Object.entries(filters).filter(([, value]) => value)).toString();
  return query ? `/?${query}` : "/";
}

/** For use inside a LIKE pattern. */
export function escapeLike(text: string): string {
  return text.replace(/[\\%_]/g, "\\$&");
}

export function formatSalary(monthlyIdr: number | null, raw: string | null): string {
  if (monthlyIdr) return `Rp ${monthlyIdr.toLocaleString("id-ID")} / month`;
  return raw || "—";
}

/** A date as the user reads it, in Jakarta time ("22 Dec", or "22 Dec 2026" with the year). */
export function formatDate(value: string | null, withYear = false): string {
  if (!value) return "—";
  return new Date(value).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    ...(withYear ? { year: "numeric" } : {}),
    timeZone: "Asia/Jakarta",
  });
}
