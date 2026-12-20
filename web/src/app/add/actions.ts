"use server";

import { eq, sql } from "drizzle-orm";
import { redirect } from "next/navigation";

import { getDb } from "@/db";
import { applications, jobs } from "@/db/schema";
import { dedupeHash } from "@/lib/dedupe";
import { parseQuickAddForm } from "@/lib/quick-add";
import { requireSession } from "@/lib/session";
import { firstOpenStage } from "@/lib/stages";

export async function addJob(data: FormData): Promise<void> {
  await requireSession();
  const { deadline, postedAt, ...job } = parseQuickAddForm(data);
  // Ingest hashes remote jobs with "remote" as the place.
  const hash = dedupeHash(job.company, job.title, job.track === "remote" ? "remote" : (job.location ?? ""));
  const jobId = sql<number>`(select ${jobs.id} from ${jobs} where ${jobs.dedupeHash} = ${hash})`;
  const db = getDb();
  // neon-http has no transaction(), but a batch is one.
  const [, , [application]] = await db.batch([
    // A job already in the feed keeps its details and is marked saved.
    db
      .insert(jobs)
      .values({
        ...job,
        dedupeHash: hash,
        workMode: job.track === "remote" ? "remote" : null,
        postedAt: postedAt && `${postedAt}T00:00:00+07:00`,
        deadlineAt: deadline && `${deadline}T23:59:59+07:00`,
        feedStatus: "saved",
      })
      .onConflictDoUpdate({ target: jobs.dedupeHash, set: { feedStatus: "saved" } }),
    db
      .insert(applications)
      .values({ jobId, stageId: firstOpenStage, deadlineAt: deadline })
      // An application that exists keeps its own deadline, or takes the new one.
      .onConflictDoUpdate({
        target: applications.jobId,
        set: { deadlineAt: sql`coalesce(${applications.deadlineAt}, excluded.deadline_at)` },
      }),
    db.select({ id: applications.id }).from(applications).where(eq(applications.jobId, jobId)),
  ]);
  redirect(`/board/${application.id}`);
}
