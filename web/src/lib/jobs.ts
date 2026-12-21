import { and, desc, eq, ilike, ne, or, sql } from "drizzle-orm";
import type { NeonHttpDatabase } from "drizzle-orm/neon-http";

import { getDb } from "@/db";
import { jobs, searchPreferences } from "@/db/schema";

import { markBlocked } from "./blocked";
import { escapeLike, PAGE_LIMIT, type FeedFilters } from "./feed";
import { requireSession } from "./session";

// Not select(): that would fetch every job's 384-number embedding too.
const COLUMNS = {
  id: jobs.id,
  title: jobs.title,
  company: jobs.company,
  location: jobs.location,
  geoEligibility: jobs.geoEligibility,
  seniority: jobs.seniority,
  salaryMonthlyIdr: jobs.salaryMonthlyIdr,
  salaryRaw: jobs.salaryRaw,
  source: jobs.source,
  applyUrl: jobs.applyUrl,
  postedAt: jobs.postedAt,
  feedStatus: jobs.feedStatus,
  matchScore: jobs.matchScore,
  matchReasons: jobs.matchReasons,
  restrictionNote: jobs.restrictionNote,
};

export function jobsQuery(db: NeonHttpDatabase, { tab, q, source, region, level, sort }: FeedFilters) {
  const pattern = `%${escapeLike(q)}%`;
  const newest = [sql`${jobs.postedAt} desc nulls last`, desc(jobs.createdAt), desc(jobs.id)];
  return db
    .select(COLUMNS)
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
    .orderBy(...(sort === "match" ? [sql`${jobs.matchScore} desc nulls last`, ...newest] : newest))
    .limit(PAGE_LIMIT);
}

export async function listJobs(filters: FeedFilters) {
  await requireSession();
  const db = getDb();
  const [rows, [preferences]] = await Promise.all([
    jobsQuery(db, filters),
    db.select({ blocked: searchPreferences.blockedCompanies }).from(searchPreferences).limit(1),
  ]);
  return markBlocked(rows, preferences?.blocked ?? [], filters.sort);
}
