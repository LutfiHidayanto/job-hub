/** Must give the same hashes as dedupe_hash() in ingest/src/jobhub_ingest/normalize.py. */

import { createHash } from "node:crypto";

const COMPANY_SUFFIXES = ["inc", "llc", "ltd", "limited", "gmbh", "corp", "co", "pt", "tbk", "pte"];

// Python's \w and \b cover every Unicode letter, JavaScript's only ASCII.
const WORD = "[\\p{L}\\p{N}_]";
const SPLIT_WORD = new RegExp(`(?<!${WORD})(full|front|back)[\\s-]+(stack|end)(?!${WORD})`, "gu");

/** Lowercase words only, with common spelling variants joined. */
export function canonical(text: string): string {
  const lower = text.normalize("NFKC").toLowerCase().replace(SPLIT_WORD, "$1$2");
  return (lower.match(/[\p{L}\p{N}_+#]+/gu) ?? []).join(" ");
}

export function dedupeHash(company: string, title: string, place: string): string {
  const words = canonical(company).split(" ");
  while (words.length > 1 && COMPANY_SUFFIXES.includes(words[words.length - 1])) words.pop();
  if (words.length > 1 && words[0] === "pt") words.shift();
  const bare = title
    .replace(/[([][^)\]]*remote[^)\]]*[)\]]/gi, " ")
    .replace(/\s*[-–—,|]\s*(?:fully )?remote\s*$/i, "");
  const key = [words.join(" "), canonical(bare), canonical(place)].join("|");
  return createHash("sha256").update(key).digest("hex");
}
