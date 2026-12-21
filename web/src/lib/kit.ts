import { asc, eq } from "drizzle-orm";

import { getDb } from "@/db";
import { answers, applications, searchPreferences } from "@/db/schema";

import { checkId } from "./application";
import { requireSession } from "./session";

/** The cover-letter template and the saved answers (session required). */
export async function getKit() {
  await requireSession();
  const db = getDb();
  const [[preferences], saved] = await Promise.all([
    db.select({ template: searchPreferences.coverLetterTemplate }).from(searchPreferences).limit(1),
    db.select().from(answers).orderBy(asc(answers.question), asc(answers.id)),
  ]);
  return { template: preferences?.template ?? null, answers: saved };
}

/** The cover letter saved on a job's application, if any. */
export async function getSavedCoverLetter(jobId: number): Promise<string | null> {
  await requireSession();
  checkId(jobId);
  const [row] = await getDb()
    .select({ coverLetter: applications.coverLetter })
    .from(applications)
    .where(eq(applications.jobId, jobId))
    .limit(1);
  return row?.coverLetter ?? null;
}
