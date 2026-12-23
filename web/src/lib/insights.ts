/** The numbers behind /insights: what the jobs in the Feed ask for. */
import { and, eq, ne } from "drizzle-orm";
import type { NeonHttpDatabase } from "drizzle-orm/neon-http";

import { getDb } from "@/db";
import { jobs, searchPreferences } from "@/db/schema";

import { isBlockedCompany } from "./blocked";
import { CATEGORIES, TABS, type SearchParams } from "./feed";
import { requireSession } from "./session";
import { canonicalSkill, isSoftSkill } from "./skills";

const TOP_SKILLS = 15;
const TOP_MISSING = 10;
const MIN_SALARIES = 3;

const YEAR_BUCKETS = [
  { name: "No experience", from: 0 },
  { name: "1 year", from: 1 },
  { name: "2 years", from: 2 },
  { name: "3–4 years", from: 3 },
  { name: "5+ years", from: 5 },
];

export type InsightFilters = { tab: string; category: string };

export function parseInsightFilters(params: SearchParams): InsightFilters {
  const read = (key: string) => {
    const value = params[key];
    return (Array.isArray(value) ? value[0] : value) ?? "";
  };
  const tab = read("tab");
  const category = read("category");
  return {
    tab: TABS.some((t) => t.value === tab) ? tab : "",
    category: Object.hasOwn(CATEGORIES, category) ? category : "",
  };
}

export function insightsQuery(db: NeonHttpDatabase, { tab, category }: InsightFilters) {
  return db
    .select({
      company: jobs.company,
      track: jobs.track,
      category: jobs.category,
      skills: jobs.skills,
      minYears: jobs.minYears,
      freshGrad: jobs.freshGrad,
      salaryMonthlyIdr: jobs.salaryMonthlyIdr,
    })
    .from(jobs)
    .where(
      and(
        ne(jobs.feedStatus, "dismissed"),
        tab ? eq(jobs.track, tab) : undefined,
        category ? eq(jobs.category, category) : undefined,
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

export function summarize(rows: InsightRow[], mySkills: string[]) {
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
