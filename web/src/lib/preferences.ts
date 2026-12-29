/** Parsing for the settings forms. */

import { LEVELS, REGIONS, SOURCE_NAMES } from "./feed";

// The digest leaves these out by name, so they can't be renamed or deleted.
// Keep in step with CLOSED_STAGES in ingest/src/jobhub_ingest/digest.py.
export const CLOSED_STAGES = ["Rejected", "Ghosted"];

// Plain digits, or groups of three. Anything with decimals is refused rather than
// read as a far larger number. Shared with the input's pattern.
export const SALARY_PATTERN = "\\d{1,12}|\\d{1,3}([., ]\\d{3}){1,3}";

export function parsePreferences(data: FormData) {
  const lines = (name: string, max = 100) => {
    const value = data.get(name);
    if (typeof value !== "string") return [];
    const trimmed = value.split("\n").map((line) => line.trim().slice(0, 100));
    return [...new Set(trimmed.filter(Boolean))].slice(0, max);
  };
  const checked = (name: string, options: Record<string, string>) =>
    data.getAll(name).filter((v): v is string => typeof v === "string" && Object.hasOwn(options, v));

  const salary = String(data.get("minSalaryIdr") ?? "").trim();
  if (salary && !new RegExp(`^(${SALARY_PATTERN})$`).test(salary)) throw new Error("Invalid salary");

  return {
    includeKeywords: lines("includeKeywords"),
    excludeKeywords: lines("excludeKeywords"),
    seniorityLevels: checked("seniorityLevels", LEVELS),
    locations: lines("locations"),
    remoteRegions: checked("remoteRegions", REGIONS),
    minSalaryIdr: Number(salary.replace(/\D/g, "")) || null,
    enabledSources: checked("enabledSources", SOURCE_NAMES),
    // The Block button adds to this list without a limit, so a save must not cut it at 100.
    blockedCompanies: lines("blockedCompanies", 2000),
  };
}

export const MATCH_SUMMARY_MAX = 1000;
export const MAX_EXPERIENCE = 50;

/**
 * What the recommender scores jobs against: skills and a short summary of the work you want.
 * Deliberately no name, email or phone: this is stored in the database.
 */
export function parseMatchProfile(data: FormData) {
  const skills = data.get("matchSkills");
  const summary = data.get("matchSummary");
  const lines = typeof skills === "string" ? skills.split("\n").map((line) => line.trim().slice(0, 50)) : [];
  const years = String(data.get("experienceYears") ?? "").trim();
  if (years && !(/^\d{1,2}$/.test(years) && Number(years) <= MAX_EXPERIENCE)) {
    throw new Error("Invalid experience");
  }
  return {
    matchSkills: [...new Set(lines.filter(Boolean))].slice(0, 50),
    matchSummary: typeof summary === "string" ? summary.trim().slice(0, MATCH_SUMMARY_MAX) : "",
    experienceYears: years ? Number(years) : null,
  };
}

export function parseStageName(data: FormData): string {
  const value = data.get("name");
  const name = typeof value === "string" ? value.trim().slice(0, 50) : "";
  if (!name) throw new Error("Invalid stage name");
  return name;
}

/** The ids with one moved a place up (-1) or down (1), or null if it can't move. */
export function swapped(ids: number[], id: number, step: -1 | 1): number[] | null {
  const from = ids.indexOf(id);
  const to = from + step;
  if (from < 0 || to < 0 || to >= ids.length) return null;
  const next = [...ids];
  [next[from], next[to]] = [next[to], next[from]];
  return next;
}
