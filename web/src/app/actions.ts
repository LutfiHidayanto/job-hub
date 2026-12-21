"use server";

import { and, eq, exists, isNull, notExists, sql } from "drizzle-orm";
import { refresh } from "next/cache";

import { getDb } from "@/db";
import { applications, jobEvents, jobs, searchPreferences } from "@/db/schema";
import { checkId } from "@/lib/application";
import { addBlockedCompany, entriesToDrop } from "@/lib/block";
import { requireSession } from "@/lib/session";
import { firstOpenStage } from "@/lib/stages";

export async function saveJob(jobId: number): Promise<void> {
  await requireSession();
  checkId(jobId);
  const db = getDb();
  // neon-http has no transaction(), but a batch is one.
  await db.batch([
    db.update(jobs).set({ feedStatus: "saved" }).where(eq(jobs.id, jobId)),
    db
      .insert(applications)
      .values({
        jobId,
        stageId: firstOpenStage,
      })
      .onConflictDoNothing({ target: applications.jobId }),
    db.insert(jobEvents).values({ jobId, kind: "save" }),
  ]);
  refresh();
}

export async function dismissJob(jobId: number): Promise<void> {
  await requireSession();
  checkId(jobId);
  const db = getDb();
  // A saved job stays: it already has an application, so only a new one gets a dismiss event.
  // The event goes first, while the job is still "new".
  const isNew = and(eq(jobs.id, jobId), eq(jobs.feedStatus, "new"));
  await db.batch([
    db.execute(
      sql`insert into ${jobEvents} (job_id, kind) select ${jobs.id}, 'dismiss' from ${jobs} where ${isNew}`,
    ),
    db.update(jobs).set({ feedStatus: "dismissed" }).where(isNew),
  ]);
  refresh();
}

/**
 * Takes a save back: the job returns to the feed and its save event goes. An application you have
 * already worked on (moved, dated, noted) is left alone, and then the job stays saved.
 */
export async function undoSave(jobId: number): Promise<void> {
  await requireSession();
  checkId(jobId);
  const db = getDb();
  const noApplication = notExists(db.select().from(applications).where(eq(applications.jobId, jobId)));
  // A stale or repeated undo must do nothing: every statement needs the job to still be saved.
  const stillSaved = exists(
    db.select().from(jobs).where(and(eq(jobs.id, jobId), eq(jobs.feedStatus, "saved"))),
  );
  await db.batch([
    db.delete(applications).where(
      and(
        eq(applications.jobId, jobId),
        eq(applications.stageId, firstOpenStage),
        isNull(applications.cvVersion),
        isNull(applications.appliedAt),
        isNull(applications.deadlineAt),
        isNull(applications.nextActionDate),
        isNull(applications.nextActionNote),
        isNull(applications.stageNotes),
        stillSaved,
      ),
    ),
    db.execute(
      sql`delete from ${jobEvents} where ${jobEvents.id} = (select max(id) from job_events where job_id = ${jobId} and kind = 'save') and ${noApplication} and ${stillSaved}`,
    ),
    db
      .update(jobs)
      .set({ feedStatus: "new" })
      .where(and(eq(jobs.id, jobId), eq(jobs.feedStatus, "saved"), noApplication)),
  ]);
  refresh();
}

/** Takes a dismiss back: the job returns to the feed and its latest dismiss event goes. */
export async function undoDismiss(jobId: number): Promise<void> {
  await requireSession();
  checkId(jobId);
  const db = getDb();
  // The event goes first, while the job is still dismissed, so a repeated undo removes nothing.
  await db.batch([
    db.execute(
      sql`delete from ${jobEvents} where ${jobEvents.id} = (select max(id) from job_events where job_id = ${jobId} and kind = 'dismiss') and exists (select 1 from jobs where id = ${jobId} and feed_status = 'dismissed')`,
    ),
    db
      .update(jobs)
      .set({ feedStatus: "new" })
      .where(and(eq(jobs.id, jobId), eq(jobs.feedStatus, "dismissed"))),
  ]);
  refresh();
}

export async function blockCompany(jobId: number): Promise<void> {
  await requireSession();
  checkId(jobId);
  await addBlockedCompany(getDb(), jobId);
  refresh();
}

/** Removes the list entries that match the job's company (a word like "sekuritas" goes too). */
export async function unblockCompany(jobId: number): Promise<void> {
  await requireSession();
  checkId(jobId);
  const db = getDb();
  const [[job], [preferences]] = await Promise.all([
    db.select({ company: jobs.company }).from(jobs).where(eq(jobs.id, jobId)),
    db
      .select({ id: searchPreferences.id, blocked: searchPreferences.blockedCompanies })
      .from(searchPreferences)
      .limit(1),
  ]);
  if (job && preferences) {
    const drop = new Set(entriesToDrop(job.company, preferences.blocked));
    if (drop.size) {
      await db
        .update(searchPreferences)
        .set({ blockedCompanies: preferences.blocked.filter((entry) => !drop.has(entry)) })
        .where(eq(searchPreferences.id, preferences.id));
    }
  }
  refresh();
}
