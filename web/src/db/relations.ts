import { relations } from "drizzle-orm/relations";
import { jobs, applications, pipelineStages } from "./schema";

export const applicationsRelations = relations(applications, ({one}) => ({
	job: one(jobs, {
		fields: [applications.jobId],
		references: [jobs.id]
	}),
	pipelineStage: one(pipelineStages, {
		fields: [applications.stageId],
		references: [pipelineStages.id]
	}),
}));

export const jobsRelations = relations(jobs, ({many}) => ({
	applications: many(applications),
}));

export const pipelineStagesRelations = relations(pipelineStages, ({many}) => ({
	applications: many(applications),
}));