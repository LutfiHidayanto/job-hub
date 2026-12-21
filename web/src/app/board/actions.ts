"use server";

import { and, eq, ne, sql } from "drizzle-orm";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";

import { getDb } from "@/db";
import { applications, jobEvents, pipelineStages } from "@/db/schema";
import { checkId, parseApplicationForm } from "@/lib/application";
import { requireSession } from "@/lib/session";

export async function moveApplication(id: number, stageId: number): Promise<void> {
  await requireSession();
  checkId(id);
  checkId(stageId);
  // An unknown stage fails on the foreign key. The event goes first, while the old stage is still
  // set, so dragging a card back onto its own column records nothing.
  const db = getDb();
  await db.batch([
    db.execute(
      sql`insert into ${jobEvents} (job_id, kind, detail)
        select ${applications.jobId}, 'stage', ${pipelineStages.name}
        from ${applications}
        join ${pipelineStages} on ${pipelineStages.id} = ${stageId}
        where ${and(eq(applications.id, id), ne(applications.stageId, stageId))}`,
    ),
    db
      .update(applications)
      .set({ stageId, updatedAt: sql`now()` })
      .where(eq(applications.id, id)),
  ]);
  refresh();
}

export async function updateApplication(id: number, data: FormData): Promise<void> {
  await requireSession();
  checkId(id);
  const values = parseApplicationForm(data);
  await getDb()
    .update(applications)
    .set({ ...values, updatedAt: sql`now()` })
    .where(eq(applications.id, id));
  redirect("/board");
}
