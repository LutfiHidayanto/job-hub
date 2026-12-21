import { desc } from "drizzle-orm";

import { getDb } from "@/db";
import { scrapeRuns } from "@/db/schema";

import { SOURCE_NAMES } from "./feed";
import { requireSession } from "./session";
import { getPreferences } from "./settings";

export const RECENT_RUNS = 10;
/** Ingest runs every 6 hours, so a day without a run means something is stuck. */
export const STALE_AFTER_MS = 24 * 60 * 60 * 1000;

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
      name: SOURCE_NAMES[source] ?? source,
      status: run?.status ?? "never",
      stale: !run || now.getTime() - new Date(run.startedAt).getTime() > STALE_AFTER_MS,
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
    recent: runs.slice(0, RECENT_RUNS),
  };
}
