"use server";

import { and, eq, exists, inArray, isNull, ne, notExists, sql } from "drizzle-orm";
import { refresh } from "next/cache";

import { getDb } from "@/db";
import { applications, jobEvents, jobs, searchPreferences } from "@/db/schema";
import { checkEventIds, checkPrevious, planApply, todayJakarta, type Previous } from "@/lib/apply";
import { readApplyState } from "@/lib/apply-db";
import { checkId } from "@/lib/application";
import { parseApplyEmail } from "@/lib/cover-letter";
import { addBlockedCompany, entriesToDrop } from "@/lib/block";
import { requireSession } from "@/lib/session";
import { firstOpenStage } from "@/lib/stages";

export async function saveJob(jobId: number): Promise<void> {
  await requireSession();
  checkId(jobId);
  const db = getDb();
  // neon-http has no transaction(), but a batch is one.
  await db.batch([
    // The event goes first, while the status is still the old one, so a double press adds one event.
    db.execute(
      sql`insert into ${jobEvents} (job_id, kind) select ${jobs.id}, 'save' from ${jobs} where ${and(eq(jobs.id, jobId), ne(jobs.feedStatus, "saved"))}`,
    ),
    db.update(jobs).set({ feedStatus: "saved" }).where(eq(jobs.id, jobId)),
    db
      .insert(applications)
      .values({
        jobId,
        stageId: firstOpenStage,
      })
      .onConflictDoNothing({ target: applications.jobId }),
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
        isNull(applications.coverLetter),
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
        .set({
          blockedCompanies: preferences.blocked.filter((entry) => !drop.has(entry)),
          updatedAt: sql`now()`,
        })
        .where(eq(searchPreferences.id, preferences.id));
    }
  }
  refresh();
}

export type ApplyResult = {
  /** False when the job was already applied to (or further along): nothing was written. */
  changed: boolean;
  stage: string;
  movedTo: number;
  previous: Previous;
  /** The events Apply wrote, so Undo removes exactly those. */
  eventIds: number[];
};

/**
 * One click apply: saves the job if needed, moves it to "Applied" and dates it today (Jakarta).
 * An application that is already at or past Applied is left alone. Nothing is sent anywhere.
 */
export async function applyToJob(jobId: number): Promise<ApplyResult> {
  await requireSession();
  checkId(jobId);
  const db = getDb();
  const state = await readApplyState(db, jobId);
  if (state.feedStatus === null) throw new Error("Job not found");
  const plan = planApply({ ...state, feedStatus: state.feedStatus, today: todayJakarta() });
  const stage = state.stages.find((s) => s.id === plan.stageId)?.name ?? "Applied";
  const result: ApplyResult = {
    changed: plan.changed,
    stage,
    movedTo: plan.stageId,
    previous: plan.previous,
    eventIds: [],
  };
  if (!plan.changed) return result;

  const returning = { id: jobEvents.id };
  const writes = [
    db.update(jobs).set({ feedStatus: "saved" }).where(eq(jobs.id, jobId)),
    db
      .insert(applications)
      .values({ jobId, stageId: plan.stageId, appliedAt: plan.appliedAt })
      .onConflictDoUpdate({
        target: applications.jobId,
        set: { stageId: plan.stageId, appliedAt: plan.appliedAt, updatedAt: sql`now()` },
      }),
    ...(plan.writeSave ? [db.insert(jobEvents).values({ jobId, kind: "save" }).returning(returning)] : []),
    db.insert(jobEvents).values({ jobId, kind: "stage", detail: stage }).returning(returning),
  ];
  const results = (await db.batch(writes as never)) as unknown as { id: number }[][];
  result.eventIds = results.slice(2).flatMap((rows) => rows.map((row) => row.id));
  refresh();
  return result;
}

/**
 * Takes an Apply back. Only acts while the application is still in the stage Apply put it in, and
 * removes only the events Apply wrote. A card that has since got notes or dates is kept.
 */
export async function undoApply(
  jobId: number,
  movedTo: number,
  previous: Previous,
  eventIds: number[],
): Promise<void> {
  await requireSession();
  checkId(jobId);
  checkId(movedTo);
  if (!checkPrevious(previous, movedTo) || !checkEventIds(eventIds)) throw new Error("Invalid undo");
  const db = getDb();
  const stillApplied = exists(
    db
      .select()
      .from(applications)
      .where(and(eq(applications.jobId, jobId), eq(applications.stageId, movedTo))),
  );
  const hadApplication = previous.stageId !== null;
  const noApplication = notExists(db.select().from(applications).where(eq(applications.jobId, jobId)));
  // The application Apply created is only taken away if nothing was added to it since; the events
  // must follow the same rule, or the card would stay with its history gone.
  const untouched = and(
    eq(applications.jobId, jobId),
    eq(applications.stageId, movedTo),
    isNull(applications.stageNotes),
    isNull(applications.nextActionDate),
    isNull(applications.nextActionNote),
    isNull(applications.deadlineAt),
    isNull(applications.coverLetter),
  );
  const removable = hadApplication ? stillApplied : exists(db.select().from(applications).where(untouched));
  const undo = [
    // The events and the job's status go first, while the application is still where Apply put it.
    ...(eventIds.length > 0
      ? [db.delete(jobEvents).where(and(eq(jobEvents.jobId, jobId), inArray(jobEvents.id, eventIds), removable))]
      : []),
    ...(hadApplication
      ? [
          db
            .update(jobs)
            .set({ feedStatus: previous.feedStatus })
            .where(and(eq(jobs.id, jobId), eq(jobs.feedStatus, "saved"), stillApplied)),
          db
            .update(applications)
            .set({ stageId: previous.stageId!, appliedAt: previous.appliedAt, updatedAt: sql`now()` })
            .where(and(eq(applications.jobId, jobId), eq(applications.stageId, movedTo))),
        ]
      : [
          db.delete(applications).where(untouched),
          db
            .update(jobs)
            .set({ feedStatus: previous.feedStatus })
            .where(and(eq(jobs.id, jobId), eq(jobs.feedStatus, "saved"), noApplication)),
        ]),
  ];
  await db.batch(undo as never);
  refresh();
}

/** The CV version sent with an application, from the Apply toast. */
export async function setCvVersion(jobId: number, value: string): Promise<boolean> {
  await requireSession();
  checkId(jobId);
  const cvVersion = typeof value === "string" ? value.trim().slice(0, 200) : "";
  const updated = await getDb()
    .update(applications)
    .set({ cvVersion: cvVersion || null, updatedAt: sql`now()` })
    .where(eq(applications.jobId, jobId))
    .returning({ id: applications.id });
  refresh();
  return updated.length > 0;
}

/** The address a listing wants applications sent to; empty clears it. */
export async function setApplyEmail(jobId: number, data: FormData): Promise<void> {
  await requireSession();
  checkId(jobId);
  const value = data.get("applyEmail");
  const applyEmail = parseApplyEmail(typeof value === "string" ? value : "");
  await getDb().update(jobs).set({ applyEmail }).where(eq(jobs.id, jobId));
  refresh();
}
