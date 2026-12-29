/** The numbers behind /insights: what the jobs in the Feed ask for. */
import { and, eq, ne, sql } from "drizzle-orm";
import type { NeonHttpDatabase } from "drizzle-orm/neon-http";

import { getDb } from "@/db";
import { jobs, searchPreferences } from "@/db/schema";

import { todayJakarta } from "./apply";
import { isBlockedCompany } from "./blocked";
import { CITIES, citiesOf, cityPattern } from "./cities";
import { addDays } from "./dates";
import { CATEGORIES, TABS, type SearchParams } from "./feed";
import { requireSession } from "./session";
import { canonicalSkill, isSoftSkill } from "./skills";

const TOP_SKILLS = 15;
const TOP_MISSING = 10;
const MIN_SALARIES = 3;
const TOP_CITIES = 12;
const TOP_COMPANIES = 10;
const WEEKS = 6;

const YEAR_BUCKETS = [
  { name: "No experience", from: 0 },
  { name: "1 year", from: 1 },
  { name: "2 years", from: 2 },
  { name: "3–4 years", from: 3 },
  { name: "5+ years", from: 5 },
];

export type InsightFilters = { tab: string; category: string; city: string };

export function parseInsightFilters(params: SearchParams): InsightFilters {
  const read = (key: string) => {
    const value = params[key];
    return (Array.isArray(value) ? value[0] : value) ?? "";
  };
  const tab = read("tab");
  const category = read("category");
  const city = read("city");
  return {
    tab: TABS.some((t) => t.value === tab) ? tab : "",
    category: Object.hasOwn(CATEGORIES, category) ? category : "",
    city: CITIES.includes(city) ? city : "",
  };
}

export function insightsQuery(db: NeonHttpDatabase, { tab, category, city }: InsightFilters) {
  return db
    .select({
      company: jobs.company,
      track: jobs.track,
      category: jobs.category,
      skills: jobs.skills,
      minYears: jobs.minYears,
      freshGrad: jobs.freshGrad,
      salaryMonthlyIdr: jobs.salaryMonthlyIdr,
      location: jobs.location,
      workMode: jobs.workMode,
      postedAt: jobs.postedAt,
      createdAt: jobs.createdAt,
    })
    .from(jobs)
    .where(
      and(
        ne(jobs.feedStatus, "dismissed"),
        tab ? eq(jobs.track, tab) : undefined,
        category ? eq(jobs.category, category) : undefined,
        city ? sql`${jobs.location} ~* ${cityPattern(city)}` : undefined,
      ),
    );
}

export type InsightRow = Awaited<ReturnType<typeof insightsQuery>>[number];

export type Count = { name: string; count: number };

export function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

/** Most first; ties A to Z, so the order does not move between visits. */
function ranked(counts: Map<string, number>): Count[] {
  return [...counts]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

const add = (counts: Map<string, number>, key: string) => counts.set(key, (counts.get(key) ?? 0) + 1);

/** The Monday of a date's week, both as YYYY-MM-DD. */
function monday(day: string): string {
  return addDays(day, -((new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7));
}

/** Jobs by the week they were posted (or first seen), in Jakarta time, oldest week first. */
function byWeek(rows: InsightRow[], now: Date) {
  const thisWeek = monday(todayJakarta(now));
  const weeks = Array.from({ length: WEEKS }, (_, i) => ({ start: addDays(thisWeek, (i - WEEKS + 1) * 7), count: 0 }));
  for (const row of rows) {
    const start = monday(todayJakarta(new Date(row.postedAt ?? row.createdAt)));
    const week = weeks.find((w) => w.start === start);
    if (week) week.count += 1;
  }
  return weeks;
}

export function summarize(rows: InsightRow[], mySkills: string[], now: Date = new Date()) {
  const cities = new Map<string, number>();
  let withCity = 0;
  const companies = new Map<string, number>();
  const modes = { remote: 0, hybrid: 0, onsite: 0, unstated: 0 };
  for (const row of rows) {
    const named = citiesOf(row.location);
    if (named.length) withCity += 1;
    for (const city of named) add(cities, city);
    add(companies, row.company);
    const mode = row.workMode;
    modes[mode === "remote" || mode === "hybrid" || mode === "onsite" ? mode : "unstated"] += 1;
  }
  // Spellings that differ only in case count as one skill, shown as first seen.
  const spelled = new Map<string, string>();
  const skills = new Map<string, number>();
  let withSkills = 0;
  for (const row of rows) {
    const technical = new Map(
      (row.skills ?? [])
        .filter((skill) => !isSoftSkill(skill))
        .map((skill) => [canonicalSkill(skill).toLowerCase(), canonicalSkill(skill)]),
    );
    if (technical.size) withSkills += 1;
    for (const [key, name] of technical) {
      if (!spelled.has(key)) spelled.set(key, name);
      add(skills, spelled.get(key)!);
    }
  }
  const allSkills = ranked(skills);

  const mine = new Set(mySkills.map((skill) => canonicalSkill(skill).toLowerCase()).filter(Boolean));
  const missing = mine.size ? allSkills.filter((s) => !mine.has(s.name.toLowerCase())).slice(0, TOP_MISSING) : [];

  const categories = new Map<string, number>();
  const buckets = YEAR_BUCKETS.map((bucket) => ({ name: bucket.name, count: 0 }));
  const fresh = { yes: 0, no: 0, unstated: 0 };
  const salaries = { local: new Map<string, number[]>(), remote: new Map<string, number[]>() };
  for (const row of rows) {
    if (row.category) add(categories, row.category);
    if (row.minYears !== null) buckets[YEAR_BUCKETS.findLastIndex((b) => row.minYears! >= b.from)].count += 1;
    fresh[row.freshGrad === null ? "unstated" : row.freshGrad ? "yes" : "no"] += 1;
    if (row.salaryMonthlyIdr && row.category) {
      const group = salaries[row.track === "remote" ? "remote" : "local"];
      group.set(row.category, [...(group.get(row.category) ?? []), row.salaryMonthlyIdr]);
    }
  }
  const pay = (group: Map<string, number[]>) =>
    [...group]
      .filter(([, values]) => values.length >= MIN_SALARIES)
      .map(([category, values]) => ({ category, median: median(values), count: values.length }))
      .sort((a, b) => b.median - a.median);

  return {
    total: rows.length,
    skills: { stated: withSkills, top: allSkills.slice(0, TOP_SKILLS) },
    missing,
    categories: ranked(categories),
    years: { stated: buckets.reduce((sum, bucket) => sum + bucket.count, 0), buckets },
    fresh,
    salary: { local: pay(salaries.local), remote: pay(salaries.remote) },
    cities: { stated: withCity, top: ranked(cities).slice(0, TOP_CITIES) },
    companies: ranked(companies).slice(0, TOP_COMPANIES),
    modes,
    weeks: byWeek(rows, now),
  };
}

export type Insights = ReturnType<typeof summarize>;

export async function getInsights(filters: InsightFilters): Promise<Insights & { hasProfile: boolean }> {
  await requireSession();
  const db = getDb();
  const [rows, [preferences]] = await Promise.all([
    insightsQuery(db, filters),
    db
      .select({ mine: searchPreferences.matchSkills, blocked: searchPreferences.blockedCompanies })
      .from(searchPreferences)
      .limit(1),
  ]);
  const blocked = preferences?.blocked ?? [];
  const mine = preferences?.mine ?? [];
  return {
    ...summarize(
      rows.filter((row) => !isBlockedCompany(row.company, blocked)),
      mine,
    ),
    hasProfile: mine.length > 0,
  };
}
