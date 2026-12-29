import { relations } from "drizzle-orm/relations";
import { jobs, applications, pipelineStages, jobEvents, aiDrafts, emailSuggestions } from "./schema";

export const applicationsRelations = relations(applications, ({one, many}) => ({
	job: one(jobs, {
		fields: [applications.jobId],
		references: [jobs.id]
	}),
	pipelineStage: one(pipelineStages, {
		fields: [applications.stageId],
		references: [pipelineStages.id]
	}),
	emailSuggestions: many(emailSuggestions),
}));

export const jobsRelations = relations(jobs, ({many}) => ({
	applications: many(applications),
	jobEvents: many(jobEvents),
	aiDrafts: many(aiDrafts),
}));

export const pipelineStagesRelations = relations(pipelineStages, ({many}) => ({
	applications: many(applications),
}));

export const jobEventsRelations = relations(jobEvents, ({one}) => ({
	job: one(jobs, {
		fields: [jobEvents.jobId],
		references: [jobs.id]
	}),
}));

export const aiDraftsRelations = relations(aiDrafts, ({one}) => ({
	job: one(jobs, {
		fields: [aiDrafts.jobId],
		references: [jobs.id]
	}),
}));

export const emailSuggestionsRelations = relations(emailSuggestions, ({one}) => ({
	application: one(applications, {
		fields: [emailSuggestions.applicationId],
		references: [applications.id]
	}),
}));