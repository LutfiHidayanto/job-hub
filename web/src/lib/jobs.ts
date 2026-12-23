import { and, desc, eq, gte, ilike, isNotNull, ne, or, sql } from "drizzle-orm";
import type { NeonHttpDatabase } from "drizzle-orm/neon-http";

import { getDb } from "@/db";
import { jobs, searchPreferences } from "@/db/schema";

import { checkId } from "./application";
import { isBlockedCompany, markBlocked } from "./blocked";
import { cityPattern } from "./cities";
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
  category: jobs.category,
  minYears: jobs.minYears,
  maxYears: jobs.maxYears,
  freshGrad: jobs.freshGrad,
  skills: jobs.skills,
};

export function jobsQuery(db: NeonHttpDatabase, filters: FeedFilters) {
  const { tab, q, source, region, level, sort, category, fresh, skill, city, mode, pay, minpay, days } = filters;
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
        category ? eq(jobs.category, category) : undefined,
        fresh ? eq(jobs.freshGrad, true) : undefined,
        city ? sql`${jobs.location} ~* ${cityPattern(city)}` : undefined,
        mode ? eq(jobs.workMode, mode) : undefined,
        pay ? isNotNull(jobs.salaryMonthlyIdr) : undefined,
        minpay ? gte(jobs.salaryMonthlyIdr, Math.round(Number(minpay) * 1_000_000)) : undefined,
        days
          ? sql`coalesce(${jobs.postedAt}, ${jobs.createdAt}) >= now() - ${Number(days)} * interval '1 day'`
          : undefined,
        skill ? sql`exists (select 1 from unnest(${jobs.skills}) s where lower(s) = ${skill.toLowerCase()})` : undefined,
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

const DETAIL_COLUMNS = {
  ...COLUMNS,
  track: jobs.track,
  workMode: jobs.workMode,
  hiringType: jobs.hiringType,
  deadlineAt: jobs.deadlineAt,
  descriptionSnippet: jobs.descriptionSnippet,
  applyEmail: jobs.applyEmail,
};

export function jobDetailQuery(db: NeonHttpDatabase, id: number) {
  return db.select(DETAIL_COLUMNS).from(jobs).where(eq(jobs.id, id));
}

/** One job with everything the detail page shows, or undefined. */
export async function getJob(id: number) {
  await requireSession();
  checkId(id);
  const db = getDb();
  const [[job], [preferences]] = await Promise.all([
    jobDetailQuery(db, id),
    db.select({ blocked: searchPreferences.blockedCompanies }).from(searchPreferences).limit(1),
  ]);
  if (!job) return undefined;
  return { ...job, blocked: isBlockedCompany(job.company, preferences?.blocked ?? []) };
}
