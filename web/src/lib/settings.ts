import { asc, count, eq, getTableColumns } from "drizzle-orm";

import { getDb } from "@/db";
import { applications, pipelineStages, searchPreferences } from "@/db/schema";

import { requireSession } from "./session";

export async function getPreferences() {
  await requireSession();
  // The migration seeds the one row that ingest reads.
  const [preferences] = await getDb().select().from(searchPreferences).limit(1);
  return preferences;
}

export async function listStagesWithCounts() {
  await requireSession();
  return getDb()
    .select({ ...getTableColumns(pipelineStages), applications: count(applications.id) })
    .from(pipelineStages)
    .leftJoin(applications, eq(applications.stageId, pipelineStages.id))
    .groupBy(pipelineStages.id)
    .orderBy(asc(pipelineStages.position), asc(pipelineStages.id));
}
