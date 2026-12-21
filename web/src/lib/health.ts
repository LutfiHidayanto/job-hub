import { desc } from "drizzle-orm";

import { getDb } from "@/db";
import { scrapeRuns } from "@/db/schema";

import { SOURCE_NAMES } from "./feed";
import { requireSession } from "./session";
import { getPreferences } from "./settings";

export const RECENT_RUNS = 10;
/** Most sources run every 6 hours; these run once a day, so a day's delay is normal. */
export const DAILY_SOURCES = ["kitalulus", "linkedin"];
const HOUR = 60 * 60 * 1000;
export const STALE_AFTER_MS = 24 * HOUR;
export const DAILY_STALE_AFTER_MS = 36 * HOUR;

export function isWatch(source: string): boolean {
  return source.startsWith("watch-");
}

export function sourceName(source: string): string {
  return isWatch(source) ? `Page watch: ${source.slice("watch-".length)}` : (SOURCE_NAMES[source] ?? source);
}

export type Run = typeof scrapeRuns.$inferSelect;

export type SourceHealth = {
  source: string;
  name: string;
  /** "never" when the source has no run on record. */
  status: Run["status"] | "never";
  stale: boolean;
  run: Run | null;
};

/** One row per source: every enabled one, plus any that has run before. `runs` is newest first. */
export function summarize(runs: Run[], enabled: string[], now: Date): SourceHealth[] {
  const latest = new Map<string, Run>();
  for (const run of runs) if (!latest.has(run.source)) latest.set(run.source, run);
  const sources = [...new Set([...enabled, ...latest.keys()])];
  return sources.map((source) => {
    const run = latest.get(source) ?? null;
    return {
      source,
      name: sourceName(source),
      status: run?.status ?? "never",
      stale:
        !run ||
        now.getTime() - new Date(run.startedAt).getTime() >
          (DAILY_SOURCES.includes(source) ? DAILY_STALE_AFTER_MS : STALE_AFTER_MS),
      run,
    };
  });
}

export async function loadHealth() {
  await requireSession();
  const [runs, preferences] = await Promise.all([
    getDb().select().from(scrapeRuns).orderBy(desc(scrapeRuns.startedAt)).limit(300),
    getPreferences(),
  ]);
  return {
    sources: summarize(runs, preferences.enabledSources, new Date()),
    // The page watchers would crowd the job sources out of the list.
    recent: runs.filter((run) => !isWatch(run.source)).slice(0, RECENT_RUNS),
  };
}
