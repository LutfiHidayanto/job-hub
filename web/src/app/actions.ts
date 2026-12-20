"use server";

import { and, eq } from "drizzle-orm";
import { refresh } from "next/cache";

import { getDb } from "@/db";
import { applications, jobs } from "@/db/schema";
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
  ]);
  refresh();
}

export async function dismissJob(jobId: number): Promise<void> {
  await requireSession();
  checkId(jobId);
  // A saved job stays: it already has an application.
  await getDb()
    .update(jobs)
    .set({ feedStatus: "dismissed" })
    .where(and(eq(jobs.id, jobId), eq(jobs.feedStatus, "new")));
  refresh();
}
