import { notInArray, sql } from "drizzle-orm";

import { pipelineStages } from "@/db/schema";

import { CLOSED_STAGES } from "./preferences";

/** The stage new applications start in. */
export const firstOpenStage = sql`(select ${pipelineStages.id} from ${pipelineStages} where ${notInArray(pipelineStages.name, CLOSED_STAGES)} order by ${pipelineStages.position} limit 1)`;
