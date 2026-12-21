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

/** Adds the jobs to the Feed as new. A job already there, in any status, is left as it is. */
export async function saveBulk(listed: Listed[]): Promise<number> {
  if (listed.length === 0) return 0;
  const added = await getDb()
    .insert(jobs)
    .values(
      listed.map((job) => ({
        source: job.source,
        track: job.track,
        title: job.title,
        company: job.company,
        location: job.location,
        applyUrl: job.applyUrl,
        postedAt: job.postedAt && `${job.postedAt}T00:00:00+07:00`,
        dedupeHash: dedupeHash(job.company, job.title, dedupePlace(job.track, job.location)),
        feedStatus: "new",
      })),
    )
    .onConflictDoNothing({ target: jobs.dedupeHash })
    .returning({ id: jobs.id });
  return added.length;
}
