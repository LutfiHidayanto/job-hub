import { sql, type SQL } from "drizzle-orm";

import { jobs } from "@/db/schema";

import { dedupeHash } from "./dedupe";
import { dedupePlace, oldDedupePlace } from "./place";

type Job = { company: string; title: string; track: string; location: string | null };

/** The hash a hand-saved job gets today. */
export function jobHash(job: Job): string {
  return dedupeHash(job.company, job.title, dedupePlace(job.track, job.location));
}

/** The hash to save under: the old one when a row still has it, so saving again finds that row. */
export function storedHash(job: Job): SQL<string> {
  const hash = jobHash(job);
  const old = dedupeHash(job.company, job.title, oldDedupePlace(job.track, job.location));
  if (old === hash) return sql<string>`${hash}`;
  return sql<string>`coalesce((select old.dedupe_hash from ${jobs} old where old.dedupe_hash = ${old}), ${hash})`;
}
