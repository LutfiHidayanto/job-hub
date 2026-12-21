import { and, asc, desc, eq, gte, isNotNull, isNull, lte, notInArray, sql } from "drizzle-orm";
import type { NeonHttpDatabase } from "drizzle-orm/neon-http";

import { getDb } from "@/db";
import { applications, jobs, pipelineStages, searchPreferences } from "@/db/schema";

import { isBlockedCompany } from "./blocked";
import { STRONG_MATCH } from "./feed";
import { CLOSED_STAGES } from "./preferences";
import { appliedStageId } from "./stages";
import { requireSession } from "./session";
import { todayJakarta } from "./apply";

const LIMIT = 10;
const DEADLINE_DAYS = 7;
const FOLLOW_UP_DAYS = 14;
const NEW_DAYS = 7;
// Blocked companies are dropped after the query, so ask for more than the section shows.
const STRONG_FETCH = 40;

/** Calendar-date arithmetic on YYYY-MM-DD strings, so no time zone gets involved. */
export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

export function daysBetween(from: string, to: string): number {
  const ms = (s: string) => {
    const [y, m, d] = s.split("-").map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((ms(to) - ms(from)) / 86_400_000);
}

/** "today", "tomorrow", "in 3 days", "yesterday", "3 days ago" for a day offset from today. */
export function relativeDays(offset: number): string {
  if (offset === 0) return "today";
  if (offset === 1) return "tomorrow";
  if (offset === -1) return "yesterday";
  return offset > 0 ? `in ${offset} days` : `${-offset} days ago`;
}

const open = notInArray(pipelineStages.name, CLOSED_STAGES);

/** The job's deadline as a Jakarta calendar date. */
const jobDeadline = sql<string>`((${jobs.deadlineAt} at time zone 'Asia/Jakarta')::date)`;
const deadline = sql<string>`coalesce(${applications.deadlineAt}, ${jobDeadline})`;

const base = { jobId: jobs.id, title: jobs.title, company: jobs.company };

/** Saved jobs and open applications with a deadline in the next 7 days, not applied yet. */
export function deadlinesQuery(db: NeonHttpDatabase, today: string) {
  return db
    .select({ ...base, date: deadline })
    .from(applications)
    .innerJoin(jobs, eq(applications.jobId, jobs.id))
    .innerJoin(pipelineStages, eq(applications.stageId, pipelineStages.id))
    .where(
      and(
        open,
        isNull(applications.appliedAt),
        sql`${deadline} between ${today} and ${addDays(today, DEADLINE_DAYS)}`,
      ),
    )
    .orderBy(asc(deadline))
    .limit(LIMIT);
}

/** Next actions due today or earlier on open applications. */
export function nextActionsQuery(db: NeonHttpDatabase, today: string) {
  return db
    .select({ ...base, date: applications.nextActionDate, note: applications.nextActionNote })
    .from(applications)
    .innerJoin(jobs, eq(applications.jobId, jobs.id))
    .innerJoin(pipelineStages, eq(applications.stageId, pipelineStages.id))
    .where(and(open, isNotNull(applications.nextActionDate), lte(applications.nextActionDate, today)))
    .orderBy(asc(applications.nextActionDate))
    .limit(LIMIT);
}

/** Saved jobs you have not applied to, the longest-waiting first. */
export function savedQuery(db: NeonHttpDatabase) {
  return db
    .select({ ...base, since: applications.updatedAt })
    .from(applications)
    .innerJoin(jobs, eq(applications.jobId, jobs.id))
    .innerJoin(pipelineStages, eq(applications.stageId, pipelineStages.id))
    .where(and(open, eq(jobs.feedStatus, "saved"), isNull(applications.appliedAt)))
    .orderBy(asc(applications.updatedAt))
    .limit(LIMIT);
}

/** New jobs the recommender scored Strong in the last week. */
export function strongNewQuery(db: NeonHttpDatabase, today: string) {
  return db
    .select({ ...base, score: jobs.matchScore })
    .from(jobs)
    .where(
      and(
        eq(jobs.feedStatus, "new"),
        gte(jobs.matchScore, STRONG_MATCH),
        gte(jobs.createdAt, sql`${addDays(today, -NEW_DAYS)}::date`),
      ),
    )
    .orderBy(desc(jobs.matchScore))
    .limit(STRONG_FETCH);
}

/** Applications still sitting in Applied after two weeks: time to follow up. */
export function followUpQuery(db: NeonHttpDatabase, today: string) {
  return db
    .select({ ...base, date: applications.appliedAt })
    .from(applications)
    .innerJoin(jobs, eq(applications.jobId, jobs.id))
    .innerJoin(pipelineStages, eq(applications.stageId, pipelineStages.id))
    .where(and(sql`${applications.stageId} = ${appliedStageId}`, lte(applications.appliedAt, addDays(today, -FOLLOW_UP_DAYS))))
    .orderBy(asc(applications.appliedAt))
    .limit(LIMIT);
}

export type TodayData = Awaited<ReturnType<typeof getToday>>;

export async function getToday() {
  await requireSession();
  const db = getDb();
  const today = todayJakarta();
  const [deadlines, actions, saved, strong, followUp, [preferences]] = await Promise.all([
    deadlinesQuery(db, today),
    nextActionsQuery(db, today),
    savedQuery(db),
    strongNewQuery(db, today),
    followUpQuery(db, today),
    db.select({ blocked: searchPreferences.blockedCompanies }).from(searchPreferences).limit(1),
  ]);
  const blocked = preferences?.blocked ?? [];
  return {
    today,
    deadlines,
    actions,
    saved,
    strong: strong.filter((job) => !isBlockedCompany(job.company, blocked)).slice(0, LIMIT),
    followUp,
  };
}
