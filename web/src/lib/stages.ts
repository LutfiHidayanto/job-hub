import { notInArray, sql } from "drizzle-orm";

import { pipelineStages } from "@/db/schema";

import { CLOSED_STAGES } from "./preferences";

/** The stage new applications start in. */
export const firstOpenStage = sql`(select ${pipelineStages.id} from ${pipelineStages} where ${notInArray(pipelineStages.name, CLOSED_STAGES)} order by ${pipelineStages.position} limit 1)`;

/**
 * The stage Apply puts a job in: the one named "Applied", else the second open stage (the same
 * rule as `appliedStage` in apply.ts).
 */
export const appliedStageId = sql`coalesce((select ${pipelineStages.id} from ${pipelineStages} where ${pipelineStages.name} = 'Applied'), (select ${pipelineStages.id} from ${pipelineStages} where ${notInArray(pipelineStages.name, CLOSED_STAGES)} order by ${pipelineStages.position} offset 1 limit 1))`;
