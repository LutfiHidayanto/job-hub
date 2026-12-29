"use server";

import { and, eq, ne, sql } from "drizzle-orm";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";

import { getDb } from "@/db";
import { applications, jobEvents, pipelineStages } from "@/db/schema";
import { aiPrompt } from "@/lib/ai-prompt";
import { checkId, parseApplicationForm } from "@/lib/application";
import { todayJakarta } from "@/lib/apply";
import { getApplication } from "@/lib/board";
import { fetchPage } from "@/lib/fetch-page";
import { fullDescription } from "@/lib/job-page";
import { requireSession } from "@/lib/session";
import { appliedAfterMove } from "@/lib/stages";

/** A stage event, recorded before the move, while the old stage is still set. */
function stageEvent(db: ReturnType<typeof getDb>, id: number, stageId: number) {
  return db.execute(
    sql`insert into ${jobEvents} (job_id, kind, detail)
      select ${applications.jobId}, 'stage', ${pipelineStages.name}
      from ${applications}
      join ${pipelineStages} on ${pipelineStages.id} = ${stageId}
      where ${and(eq(applications.id, id), ne(applications.stageId, stageId))}`,
  );
}

export async function moveApplication(id: number, stageId: number): Promise<void> {
  await requireSession();
  checkId(id);
  checkId(stageId);
  // An unknown stage fails on the foreign key. The event goes first, while the old stage is still
  // set, so dragging a card back onto its own column records nothing.
  const db = getDb();
  await db.batch([
    stageEvent(db, id, stageId),
    db
      .update(applications)
      .set({ stageId, appliedAt: appliedAfterMove(stageId, todayJakarta()), updatedAt: sql`now()` })
      .where(eq(applications.id, id)),
  ]);
  refresh();
}

/** The whole listing is not stored, so read its page. LinkedIn is never fetched. */
async function readListing(address: string): Promise<string> {
  const host = URL.parse(address)?.hostname ?? "";
  if (/(^|\.)linkedin\.com\.?$/i.test(host)) return "";
  try {
    return fullDescription(await fetchPage(address));
  } catch {
    return "";
  }
}

/** `full` is false when only the stored excerpt (or nothing) could be used. */
export async function listingPrompt(id: number): Promise<{ prompt: string; full: boolean }> {
  await requireSession();
  checkId(id);
  const application = await getApplication(id);
  if (!application) throw new Error("No such application");
  const listing = await readListing(application.applyUrl);
  return { prompt: aiPrompt(application, listing || (application.snippet ?? "")), full: listing !== "" };
}

export async function updateApplication(id: number, data: FormData): Promise<void> {
  await requireSession();
  checkId(id);
  const values = parseApplicationForm(data);
  const db = getDb();
  // The form always posts the date. One you changed wins; one you left alone follows the stage.
  const appliedAt = sql`case
    when ${applications.stageId} <> ${values.stageId} and ${applications.appliedAt} is not distinct from ${values.appliedAt}::date
    then ${appliedAfterMove(values.stageId, todayJakarta())}
    else ${values.appliedAt}::date end`;
  await db.batch([
    stageEvent(db, id, values.stageId),
    db
      .update(applications)
      .set({ ...values, appliedAt, updatedAt: sql`now()` })
      .where(eq(applications.id, id)),
  ]);
  redirect("/board");
}
