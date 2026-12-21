import { getDb } from "@/db";
import { jobs } from "@/db/schema";
import { dedupeHash } from "./dedupe";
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
    for (const name of ["url", "title", "company", "location"]) {
      const value = (item as Record<string, unknown>)[name];
      if (typeof value === "string") data.set(name, value);
    }
    // Results pages only list the private boards, and a thin listing never goes on the Board by itself.
    data.set("track", "id_private");
    try {
      parsed.push(parseQuickAddForm(data));
    } catch {
      // Skipped.
    }
  }
  return parsed;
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
        dedupeHash: dedupeHash(job.company, job.title, dedupePlace(job.track, job.location)),
        feedStatus: "new",
      })),
    )
    .onConflictDoNothing({ target: jobs.dedupeHash })
    .returning({ id: jobs.id });
  return added.length;
}
