import { eq, notInArray } from "drizzle-orm";

import { getDb } from "@/db";
import { applications, emailSuggestions, jobs, pipelineStages } from "@/db/schema";

import { classify, matchApplication, type Email } from "./email";
import { CLOSED_STAGES } from "./preferences";

/** Stores a suggestion per new, relevant email and returns how many. The email's text is not kept. */
export async function saveSuggestions(emails: Email[]): Promise<number> {
  const db = getDb();
  const open = await db
    .select({ id: applications.id, company: jobs.company, title: jobs.title })
    .from(applications)
    .innerJoin(jobs, eq(applications.jobId, jobs.id))
    .innerJoin(pipelineStages, eq(applications.stageId, pipelineStages.id))
    .where(notInArray(pipelineStages.name, CLOSED_STAGES));

  const rows = emails.flatMap(({ text, ...email }) => {
    const kind = classify(email.subject, text);
    const applicationId = matchApplication(open, { ...email, text });
    if (kind === "unclear" && applicationId === null) return [];
    return [{ ...email, kind, applicationId }];
  });
  if (rows.length === 0) return 0;

  const added = await db
    .insert(emailSuggestions)
    .values(rows)
    .onConflictDoNothing({ target: emailSuggestions.messageId })
    .returning({ id: emailSuggestions.id });
  return added.length;
}
