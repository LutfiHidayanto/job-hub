import { asc } from "drizzle-orm";

import { getDb } from "@/db";
import { documentChecklist } from "@/db/schema";

import { requireSession } from "./session";

export async function listDocuments() {
  await requireSession();
  return getDb().select().from(documentChecklist).orderBy(asc(documentChecklist.id));
}
