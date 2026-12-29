import { eq, sql } from "drizzle-orm";
import type { NeonHttpDatabase } from "drizzle-orm/neon-http";

import { jobs, searchPreferences } from "@/db/schema";

import { mentions } from "./keywords";

/** Adds a job's company to the blocked list in one statement, unless it is already there. */
export function addBlockedCompany(db: NeonHttpDatabase, jobId: number) {
  const company = sql`(select company from ${jobs} where ${eq(jobs.id, jobId)})`;
  return db
    .update(searchPreferences)
    .set({
      blockedCompanies: sql`array_append(${searchPreferences.blockedCompanies}, ${company})`,
      // The Settings form is rebuilt when this changes; an old form would save the old list back.
      updatedAt: sql`now()`,
    })
    .where(
      sql`${company} is not null and not (${company} = any(${searchPreferences.blockedCompanies}))`,
    );
}

/** The list entries that make this company blocked: removing them unblocks it. */
export function entriesToDrop(company: string, blocked: string[]): string[] {
  return blocked.filter((entry) => mentions(company, entry));
}
