"use server";

import { and, eq, sql } from "drizzle-orm";
import { refresh } from "next/cache";

import { getDb } from "@/db";
import { applications, jobEvents, jobs } from "@/db/schema";
import { checkId } from "@/lib/application";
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
