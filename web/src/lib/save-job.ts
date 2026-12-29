import { eq, sql } from "drizzle-orm";

import { getDb } from "@/db";
import { applications, jobEvents, jobs } from "@/db/schema";
import { dedupeHash } from "./dedupe";
import { dedupePlace } from "./place";
import type { parseQuickAddForm } from "./quick-add";
import { firstOpenStage } from "./stages";

/** Saves a job by hand (Quick Add or the extension) and returns its application id. */
export async function saveJob({
  deadline,
  postedAt,
  ...job
}: ReturnType<typeof parseQuickAddForm>): Promise<number> {
  const hash = dedupeHash(job.company, job.title, dedupePlace(job.track, job.location));
  const jobId = sql<number>`(select ${jobs.id} from ${jobs} where ${jobs.dedupeHash} = ${hash})`;
  const db = getDb();
  // neon-http has no transaction(), but a batch is one.
  const [, , , [application]] = await db.batch([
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
    // Tells the recommender, once: a job that already has an application was saved before.
    db.execute(
      sql`insert into ${jobEvents} (job_id, kind) select ${jobs.id}, 'save' from ${jobs} where ${jobs.dedupeHash} = ${hash} and not exists (select 1 from ${applications} where ${applications.jobId} = ${jobs.id})`,
    ),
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
  return application.id;
}
