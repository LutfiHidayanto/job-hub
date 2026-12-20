"use server";

import { and, eq, sql } from "drizzle-orm";
import { refresh } from "next/cache";

import { getDb } from "@/db";
import { applications, jobs, pipelineStages } from "@/db/schema";
import { requireSession } from "@/lib/session";

// Actions are public POST endpoints, so the argument can be anything.
function checkId(jobId: number): void {
  if (!Number.isInteger(jobId) || jobId < 1) throw new Error("Invalid job id");
}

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
        stageId: sql`(select ${pipelineStages.id} from ${pipelineStages} order by ${pipelineStages.position} limit 1)`,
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
