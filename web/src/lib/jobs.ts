import { and, desc, eq, ilike, ne, or, sql } from "drizzle-orm";

import { getDb } from "@/db";
import { jobs } from "@/db/schema";

import { escapeLike, PAGE_LIMIT, type FeedFilters } from "./feed";
import { requireSession } from "./session";

export async function listJobs({ tab, q, source, region, level }: FeedFilters) {
  await requireSession();
  const pattern = `%${escapeLike(q)}%`;
  return getDb()
    .select()
    .from(jobs)
    .where(
      and(
        ne(jobs.feedStatus, "dismissed"),
        tab ? eq(jobs.track, tab) : undefined,
        source ? eq(jobs.source, source) : undefined,
        region ? eq(jobs.geoEligibility, region) : undefined,
        level ? eq(jobs.seniority, level) : undefined,
        q ? or(ilike(jobs.title, pattern), ilike(jobs.company, pattern)) : undefined,
      ),
    )
    .orderBy(sql`${jobs.postedAt} desc nulls last`, desc(jobs.createdAt), desc(jobs.id))
    .limit(PAGE_LIMIT);
}
