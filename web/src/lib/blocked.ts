import { mentions } from "./keywords";

/**
 * True when the company name has every word of some entry in the blocked list.
 * Keep in step with `_mentions` in ingest/src/jobhub_ingest/filters.py, which skips their alerts.
 */
export function isBlockedCompany(company: string, blocked: string[]): boolean {
  return blocked.some((entry) => mentions(company, entry));
}

/** Adds `blocked` to each row; under the best-match sort, blocked rows go last (order kept). */
export function markBlocked<T extends { company: string }>(
  rows: T[],
  blocked: string[],
  sort: string,
): (T & { blocked: boolean })[] {
  const marked = rows.map((row) => ({ ...row, blocked: isBlockedCompany(row.company, blocked) }));
  if (sort !== "match") return marked;
  return [...marked.filter((row) => !row.blocked), ...marked.filter((row) => row.blocked)];
}
