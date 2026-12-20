"use server";

import { eq, sql } from "drizzle-orm";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";

import { getDb } from "@/db";
import { applications } from "@/db/schema";
import { checkId, parseApplicationForm } from "@/lib/application";
import { requireSession } from "@/lib/session";

export async function moveApplication(id: number, stageId: number): Promise<void> {
  await requireSession();
  checkId(id);
  checkId(stageId);
  // An unknown stage fails on the foreign key.
  await getDb()
    .update(applications)
    .set({ stageId, updatedAt: sql`now()` })
    .where(eq(applications.id, id));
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
