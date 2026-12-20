"use server";

import { and, asc, eq, notExists, notInArray, sql } from "drizzle-orm";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";

import { getDb } from "@/db";
import { applications, pipelineStages, searchPreferences } from "@/db/schema";
import { checkId } from "@/lib/application";
import { CLOSED_STAGES, parsePreferences, parseStageName, swapped } from "@/lib/preferences";
import { requireSession } from "@/lib/session";

export async function savePreferences(id: number, data: FormData): Promise<void> {
  await requireSession();
  checkId(id);
  const values = parsePreferences(data);
  await getDb()
    .update(searchPreferences)
    .set({ ...values, updatedAt: sql`now()` })
    .where(eq(searchPreferences.id, id));
  redirect("/settings?saved=1");
}

export async function addStage(data: FormData): Promise<void> {
  await requireSession();
  const name = parseStageName(data);
  const added = await getDb()
    .insert(pipelineStages)
    .values({
      name,
      position: sql`(select coalesce(max(${pipelineStages.position}), -1) + 1 from ${pipelineStages})`,
    })
    .onConflictDoNothing({ target: pipelineStages.name })
    .returning({ id: pipelineStages.id });
  redirect(added.length ? "/settings" : "/settings?error=name");
}

export async function renameStage(id: number, data: FormData): Promise<void> {
  await requireSession();
  checkId(id);
  const name = parseStageName(data);
  const renamed = await getDb()
    .update(pipelineStages)
    .set({ name })
    .where(
      and(
        eq(pipelineStages.id, id),
        notInArray(pipelineStages.name, CLOSED_STAGES),
        sql`not exists (select 1 from ${pipelineStages} as other where other.name = ${name} and other.id <> ${id})`,
      ),
    )
    .returning({ id: pipelineStages.id });
  redirect(renamed.length ? "/settings" : "/settings?error=name");
}

export async function moveStage(id: number, step: -1 | 1): Promise<void> {
  await requireSession();
  checkId(id);
  if (step !== -1 && step !== 1) throw new Error("Invalid step");
  const db = getDb();
  const stages = await db
    .select({ id: pipelineStages.id })
    .from(pipelineStages)
    .orderBy(asc(pipelineStages.position), asc(pipelineStages.id));
  const order = swapped(
    stages.map((stage) => stage.id),
    id,
    step,
  );
  if (!order) return;
  const [first, ...rest] = order.map((stageId, position) =>
    db.update(pipelineStages).set({ position }).where(eq(pipelineStages.id, stageId)),
  );
  // neon-http has no transaction(), but a batch is one.
  await db.batch([first, ...rest]);
  refresh();
}

export async function deleteStage(id: number): Promise<void> {
  await requireSession();
  checkId(id);
  const db = getDb();
  // Only an empty stage goes. New saves need at least one stage to land in.
  await db.delete(pipelineStages).where(
    and(
      eq(pipelineStages.id, id),
      notInArray(pipelineStages.name, CLOSED_STAGES),
      notExists(db.select().from(applications).where(eq(applications.stageId, pipelineStages.id))),
      sql`(select count(*) from ${pipelineStages}) > 1`,
    ),
  );
  refresh();
}
