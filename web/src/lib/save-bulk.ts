import { sql } from "drizzle-orm";

import { getDb } from "@/db";
import { jobs, searchPreferences } from "@/db/schema";
import { dedupeHash } from "./dedupe";
import { titleWanted } from "./keywords";
import { dedupePlace } from "./place";
import { parseQuickAddForm } from "./quick-add";

export const MAX_BULK = 100;

type Listed = ReturnType<typeof parseQuickAddForm>;

/** The valid jobs of a results page. Anything unreadable is skipped, not fatal. */
export function parseBulk(items: unknown[]): Listed[] {
  const parsed: Listed[] = [];
  for (const item of items) {
    if (!item || typeof item !== "object") continue;
    const data = new FormData();
    for (const name of ["url", "title", "company", "location", "postedAt"]) {
      const value = (item as Record<string, unknown>)[name];
      if (typeof value === "string") data.set(name, value);
    }
    // Results pages only list the private boards, and a thin listing never goes on the Board by itself.
    data.set("track", "id_private");
    try {
      parsed.push(parseQuickAddForm(data));
    } catch {
      // A bad date shouldn't cost the job: try again without it.
      data.delete("postedAt");
      try {
        parsed.push(parseQuickAddForm(data));
      } catch {
        // Skipped.
      }
    }
  }
  return parsed;
}

/** The jobs whose title fits the keywords in Settings, the same rule the scrapers use. */
export async function filterByKeywords(listed: Listed[]): Promise<{ kept: Listed[]; offTopic: number }> {
  if (listed.length === 0) return { kept: listed, offTopic: 0 };
  const [prefs] = await getDb().select().from(searchPreferences).limit(1);
  const kept = listed.filter((job) => titleWanted(job.title, prefs?.includeKeywords ?? [], prefs?.excludeKeywords ?? []));
  return { kept, offTopic: listed.length - kept.length };
}

/**
 * Adds the jobs to the Feed as new. A job already there keeps its status and details;
 * the only thing a repeat adds is a posted date it was missing.
 */
export async function saveBulk(listed: Listed[]): Promise<{ added: number; updated: number }> {
  if (listed.length === 0) return { added: 0, updated: 0 };
  // A page can list one job twice under two addresses, and Postgres refuses an insert that
  // meets the same hash twice. The first one stays, unless only a later one has a date.
  const unique = new Map<string, Listed>();
  for (const job of listed) {
    const hash = dedupeHash(job.company, job.title, dedupePlace(job.track, job.location));
    const known = unique.get(hash);
    if (!known || (!known.postedAt && job.postedAt)) unique.set(hash, job);
  }
  const rows = await getDb()
    .insert(jobs)
    .values(
      [...unique].map(([hash, job]) => ({
        source: job.source,
        track: job.track,
        title: job.title,
        company: job.company,
        location: job.location,
        applyUrl: job.applyUrl,
        postedAt: job.postedAt && `${job.postedAt}T00:00:00+07:00`,
        dedupeHash: hash,
        feedStatus: "new",
      })),
    )
    .onConflictDoUpdate({
      target: jobs.dedupeHash,
      set: { postedAt: sql`excluded.posted_at` },
      // Only a job with no date yet, and only when this save has one.
      setWhere: sql`${jobs.postedAt} is null and excluded.posted_at is not null`,
    })
    // A row Postgres just inserted has xmax 0; one it updated does not.
    .returning({ inserted: sql<boolean>`(xmax = 0)` });
  const inserted = rows.filter((row) => row.inserted).length;
  return { added: inserted, updated: rows.length - inserted };
}
