import { asc, eq, isNotNull, sql } from "drizzle-orm";
import type { NeonHttpDatabase } from "drizzle-orm/neon-http";

import { getDb } from "@/db";
import { applications, documentChecklist, jobs, pipelineStages } from "@/db/schema";

import { pendingDocuments, type Stage } from "./apply";
import { requireSession } from "./session";

/** What Apply needs to know: the stages, the job's feed status and its application, if any. */
export async function readApplyState(db: NeonHttpDatabase, jobId: number) {
  const [stages, job, application] = await Promise.all([
    db
      .select({ id: pipelineStages.id, name: pipelineStages.name, position: pipelineStages.position })
      .from(pipelineStages)
      .orderBy(asc(pipelineStages.position)),
    db.select({ feedStatus: jobs.feedStatus }).from(jobs).where(eq(jobs.id, jobId)).limit(1),
    db
      .select({ stageId: applications.stageId, appliedAt: applications.appliedAt })
      .from(applications)
      .where(eq(applications.jobId, jobId))
      .limit(1),
  ]);
  return {
    stages: stages as Stage[],
    feedStatus: job[0]?.feedStatus ?? null,
    application: application[0] ?? null,
  };
}

/** CV versions used before, most recent first, for the suggestions list. */
export async function listCvVersions(db: NeonHttpDatabase): Promise<string[]> {
  const rows = await db
    .select({ cv: applications.cvVersion, last: sql<string>`max(${applications.updatedAt})` })
    .from(applications)
    .where(isNotNull(applications.cvVersion))
    .groupBy(applications.cvVersion)
    .orderBy(sql`max(${applications.updatedAt}) desc`)
    .limit(10);
  return rows.flatMap((row) => (row.cv ? [row.cv] : []));
}

export function listDocuments(db: NeonHttpDatabase) {
  return db
    .select({
      docName: documentChecklist.docName,
      category: documentChecklist.category,
      status: documentChecklist.status,
      expiryDate: documentChecklist.expiryDate,
    })
    .from(documentChecklist)
    .orderBy(asc(documentChecklist.category), asc(documentChecklist.docName));
}

/** CV version suggestions for the Apply toast (session required). */
export async function getCvVersions(): Promise<string[]> {
  await requireSession();
  return listCvVersions(getDb());
}

/** Documents to sort out before a CPNS or BUMN application (session required). */
export async function getPendingDocuments(track: string) {
  await requireSession();
  if (track !== "cpns_bumn") return [];
  return pendingDocuments(await listDocuments(getDb()), new Date(), ["CPNS", "BUMN", "General"]);
}
