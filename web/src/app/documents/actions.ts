"use server";

import { eq, sql } from "drizzle-orm";
import { refresh } from "next/cache";

import { getDb } from "@/db";
import { documentChecklist } from "@/db/schema";
import { checkId } from "@/lib/application";
import { parseDocumentForm } from "@/lib/documents";
import { requireSession } from "@/lib/session";

export async function addDocument(data: FormData): Promise<void> {
  await requireSession();
  const values = parseDocumentForm(data);
  await getDb().insert(documentChecklist).values(values);
  refresh();
}

export async function updateDocument(id: number, data: FormData): Promise<void> {
  await requireSession();
  checkId(id);
  const values = parseDocumentForm(data);
  await getDb()
    .update(documentChecklist)
    .set({ ...values, updatedAt: sql`now()` })
    .where(eq(documentChecklist.id, id));
  refresh();
}

export async function deleteDocument(id: number): Promise<void> {
  await requireSession();
  checkId(id);
  await getDb().delete(documentChecklist).where(eq(documentChecklist.id, id));
  refresh();
}
