/** The place that goes into a hand-saved job's dedupe hash. */

import { canonical } from "./dedupe";

// Keep PLACE_ALIASES and placeKey in step with ingest/src/jobhub_ingest/normalize.py.
const PLACE_ALIASES: Record<string, string[]> = {
  jakarta: ["dki jakarta"],
  yogyakarta: ["jogja", "sleman", "bantul", "diy"],
  "west java": ["jawa barat", "bandung", "bekasi", "depok", "bogor", "cimahi"],
  "central java": ["jawa tengah", "semarang", "solo", "surakarta"],
  "east java": ["jawa timur", "surabaya", "malang", "sidoarjo"],
};
const PROVINCES = ["west java", "jawa barat", "central java", "jawa tengah", "east java", "jawa timur"];

/** The same city under different spellings gets one key: place_key() in ingest. */
export function placeKey(location: string): string {
  const parts = location.split(",");
  for (const [index, part] of parts.entries()) {
    const words = ` ${canonical(part)} `;
    for (const [key, aliases] of Object.entries(PLACE_ALIASES)) {
      for (const name of [key, ...aliases]) {
        if (!words.includes(` ${name} `)) continue;
        if (PROVINCES.includes(name)) return index ? city(parts[0]) : key;
        return key === "jakarta" || key === "yogyakarta" ? key : name;
      }
    }
  }
  return canonical(location);
}

/** "Kabupaten Karawang" and "Karawang" are one place. */
function city(part: string): string {
  return canonical(part).replace(/^(?:kota|kabupaten|kab) /, "");
}

// A results card says "Bandung (Hybrid)", the job's own page just "Bandung".
const WORK_MODE_SUFFIX = /\s*[([]\s*(?:hybrid|remote|on-?\s?site|wfo|wfh)\s*[)\]]\s*$/i;

/** The place as hashed until December 2026: jobs saved by hand before then still carry it. */
export function oldDedupePlace(track: string, location: string | null): string {
  return track === "remote" ? "remote" : (location ?? "").replace(WORK_MODE_SUFFIX, "").trim();
}

export function dedupePlace(track: string, location: string | null): string {
  // Ingest hashes remote jobs with "remote" as the place.
  const place = oldDedupePlace(track, location);
  return track === "remote" ? place : placeKey(place);
}
