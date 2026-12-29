import { inArray, notInArray, sql } from "drizzle-orm";

import { applications, pipelineStages } from "@/db/schema";

import { CLOSED_STAGES } from "./preferences";

/** The stage new applications start in. */
export const firstOpenStage = sql`(select ${pipelineStages.id} from ${pipelineStages} where ${notInArray(pipelineStages.name, CLOSED_STAGES)} order by ${pipelineStages.position} limit 1)`;

/**
 * The applied date after a move to another stage (Jakarta's `today`): dragging a card to Applied or
 * further dates it, and dragging it back the same day takes that date away again.
 */
export function appliedAfterMove(stageId: number, today: string) {
  const isApplied = sql`(select s.position >= (select position from pipeline_stages where id = ${appliedStageId}) from pipeline_stages s where s.id = ${stageId})`;
  // A card already at Applied or further was sent on a day nobody wrote down, not today.
  const wasApplied = sql`(select s.position >= (select position from pipeline_stages where id = ${appliedStageId}) from pipeline_stages s where s.id = ${applications.stageId})`;
  const isClosed = sql`exists (select 1 from pipeline_stages s where s.id = ${stageId} and ${inArray(sql`s.name`, CLOSED_STAGES)})`;
  return sql`case
    when ${applications.stageId} = ${stageId} or ${isClosed} then ${applications.appliedAt}
    when ${isApplied} and ${wasApplied} then ${applications.appliedAt}
    when ${isApplied} then coalesce(${applications.appliedAt}, ${today}::date)
    else nullif(${applications.appliedAt}, ${today}::date) end`;
}

/**
 * The stage Apply puts a job in: the one named "Applied", else the second open stage (the same
 * rule as `appliedStage` in apply.ts).
 */
export const appliedStageId = sql`coalesce((select ${pipelineStages.id} from ${pipelineStages} where ${pipelineStages.name} = 'Applied'), (select ${pipelineStages.id} from ${pipelineStages} where ${notInArray(pipelineStages.name, CLOSED_STAGES)} order by ${pipelineStages.position} offset 1 limit 1))`;
