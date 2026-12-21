/** The title rule the scrapers use (filters.py), so a bulk save keeps the same kind of jobs. */

import { canonical } from "./dedupe";

/** True when every word of the keyword is in the title, in any order. */
export function mentions(title: string, keyword: string): boolean {
  const words = canonical(keyword).split(" ").filter(Boolean);
  const have = new Set(canonical(title).split(" "));
  return words.length > 0 && words.every((word) => have.has(word));
}

/** No include keywords means every title passes; any exclude keyword rejects. Blank entries are ignored. */
export function titleWanted(title: string, include: string[], exclude: string[]): boolean {
  const wanted = include.filter((keyword) => keyword.trim());
  if (wanted.length > 0 && !wanted.some((keyword) => mentions(title, keyword))) return false;
  return !exclude.some((keyword) => mentions(title, keyword));
}
