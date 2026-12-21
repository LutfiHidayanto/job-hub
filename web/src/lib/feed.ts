/** Feed filters read from the URL, and the labels the table shows. */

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
    source: known("source", SOURCE_NAMES),
    region: known("region", FEED_REGIONS),
    level: known("level", LEVELS),
    sort: known("sort", SORTS),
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
