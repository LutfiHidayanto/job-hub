import { asc, desc, eq, getTableColumns, sql } from "drizzle-orm";

import { getDb } from "@/db";
import { applications, jobs, pipelineStages } from "@/db/schema";

import { checkId } from "./application";
import { requireSession } from "./session";

const jobColumns = {
  title: jobs.title,
  company: jobs.company,
  source: jobs.source,
  applyUrl: jobs.applyUrl,
};

export async function listStages() {
  await requireSession();
  return getDb().select().from(pipelineStages).orderBy(asc(pipelineStages.position));
}

export async function listCards() {
  await requireSession();
  return getDb()
    .select({
      id: applications.id,
      stageId: applications.stageId,
      deadlineAt: applications.deadlineAt,
      nextActionDate: applications.nextActionDate,
      nextActionNote: applications.nextActionNote,
      ...jobColumns,
    })
    .from(applications)
    .innerJoin(jobs, eq(applications.jobId, jobs.id))
    .orderBy(
      sql`${applications.nextActionDate} asc nulls last`,
      sql`${applications.deadlineAt} asc nulls last`,
      desc(applications.id),
    );
}

export async function getApplication(id: number) {
  await requireSession();
  checkId(id);
  const [application] = await getDb()
    .select({
      ...getTableColumns(applications),
      ...jobColumns,
      track: jobs.track,
      matchReasons: jobs.matchReasons,
      snippet: jobs.descriptionSnippet,
    })
    .from(applications)
    .innerJoin(jobs, eq(applications.jobId, jobs.id))
    .where(eq(applications.id, id));
  return application;
}

export type Stage = Awaited<ReturnType<typeof listStages>>[number];
export type Card = Awaited<ReturnType<typeof listCards>>[number];
