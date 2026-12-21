"use server";

import { and, asc, eq, notExists, notInArray, sql } from "drizzle-orm";
import { refresh } from "next/cache";
import { redirect, RedirectType } from "next/navigation";

import { getDb } from "@/db";
import { answers, applications, pipelineStages, searchPreferences } from "@/db/schema";
import { checkId } from "@/lib/application";
import { parseAnswer, parseTemplate } from "@/lib/cover-letter";
import { CLOSED_STAGES, parseMatchProfile, parsePreferences, parseStageName, swapped } from "@/lib/preferences";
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

export async function saveMatchProfile(id: number, data: FormData): Promise<void> {
  await requireSession();
  checkId(id);
  const values = parseMatchProfile(data);
  // Not touching updatedAt: it keys the preferences form, which this doesn't change.
  await getDb().update(searchPreferences).set(values).where(eq(searchPreferences.id, id));
  redirect("/settings?profile=1");
}

export async function saveCoverLetterTemplate(id: number, data: FormData): Promise<void> {
  await requireSession();
  checkId(id);
  const template = data.get("template");
  const coverLetterTemplate = parseTemplate(typeof template === "string" ? template : "");
  await getDb().update(searchPreferences).set({ coverLetterTemplate }).where(eq(searchPreferences.id, id));
  redirect("/settings?template=1");
}

export async function addAnswer(data: FormData): Promise<void> {
  await requireSession();
  const values = parseAnswer(data);
  await getDb().insert(answers).values(values);
  redirect("/settings?answer=1", RedirectType.replace);
}

export async function deleteAnswer(id: number): Promise<void> {
  await requireSession();
  checkId(id);
  await getDb().delete(answers).where(eq(answers.id, id));
  refresh();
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

// A redirect scrolls to the top, so it is only used to drop a ?saved or ?error message.
function reload(clearMessage: boolean): void {
  if (clearMessage === true) redirect("/settings", RedirectType.replace);
  refresh();
}

export async function moveStage(id: number, step: -1 | 1, clearMessage: boolean): Promise<void> {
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
  reload(clearMessage);
}

export async function deleteStage(id: number, clearMessage: boolean): Promise<void> {
  await requireSession();
  checkId(id);
  const db = getDb();
  // Only an empty stage goes. New saves need at least one open stage to land in.
  await db.delete(pipelineStages).where(
    and(
      eq(pipelineStages.id, id),
      notInArray(pipelineStages.name, CLOSED_STAGES),
      notExists(db.select().from(applications).where(eq(applications.stageId, pipelineStages.id))),
      sql`(select count(*) from ${pipelineStages} where ${notInArray(pipelineStages.name, CLOSED_STAGES)}) > 1`,
    ),
  );
  reload(clearMessage);
}
