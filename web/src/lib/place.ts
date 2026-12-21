/** The place that goes into a hand-saved job's dedupe hash. */

// A results card says "Bandung (Hybrid)", the job's own page just "Bandung".
const WORK_MODE_SUFFIX = /\s*[([]\s*(?:hybrid|remote|on-?\s?site|wfo|wfh)\s*[)\]]\s*$/i;

export function dedupePlace(track: string, location: string | null): string {
  // Ingest hashes remote jobs with "remote" as the place.
  if (track === "remote") return "remote";
  return (location ?? "").replace(WORK_MODE_SUFFIX, "").trim();
}
