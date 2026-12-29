import { pgTable, unique, integer, text, index, check, boolean, bigint, timestamp, vector, real, date, foreignKey, numeric, serial, jsonb, uniqueIndex } from "drizzle-orm/pg-core"
import { sql } from "drizzle-orm"



export const pipelineStages = pgTable("pipeline_stages", {
	id: integer().primaryKey().generatedByDefaultAsIdentity({ name: "pipeline_stages_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 2147483647, cache: 1 }),
	name: text().notNull(),
	position: integer().notNull(),
}, (table) => [
	unique("pipeline_stages_name_key").on(table.name),
]);

export const jobs = pgTable("jobs", {
	id: integer().primaryKey().generatedByDefaultAsIdentity({ name: "jobs_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 2147483647, cache: 1 }),
	dedupeHash: text("dedupe_hash").notNull(),
	source: text().notNull(),
	sourceJobId: text("source_job_id"),
	track: text().notNull(),
	title: text().notNull(),
	company: text().notNull(),
	location: text(),
	geoEligibility: text("geo_eligibility"),
	workMode: text("work_mode"),
	timezoneOverlap: boolean("timezone_overlap"),
	seniority: text(),
	hiringType: text("hiring_type"),
	salaryRaw: text("salary_raw"),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	salaryMonthlyIdr: bigint("salary_monthly_idr", { mode: "number" }),
	deadlineAt: timestamp("deadline_at", { withTimezone: true, mode: 'string' }),
	postedAt: timestamp("posted_at", { withTimezone: true, mode: 'string' }),
	applyUrl: text("apply_url").notNull(),
	descriptionSnippet: text("description_snippet"),
	feedStatus: text("feed_status").default('new').notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	embedding: vector({ dimensions: 384 }),
	matchScore: real("match_score"),
	matchReasons: text("match_reasons").array(),
	restrictionNote: text("restriction_note"),
	applyEmail: text("apply_email"),
	category: text(),
	minYears: integer("min_years"),
	maxYears: integer("max_years"),
	freshGrad: boolean("fresh_grad"),
	skills: text().array(),
}, (table) => [
	index("ix_jobs_feed").using("btree", table.feedStatus.asc().nullsLast().op("text_ops"), table.postedAt.asc().nullsLast().op("timestamptz_ops")),
	unique("jobs_source_source_job_id_key").on(table.sourceJobId, table.source),
	unique("jobs_dedupe_hash_key").on(table.dedupeHash),
	check("jobs_track_check", sql`track = ANY (ARRAY['remote'::text, 'id_private'::text, 'cpns_bumn'::text])`),
	check("jobs_feed_status_check", sql`feed_status = ANY (ARRAY['new'::text, 'saved'::text, 'dismissed'::text])`),
]);

export const searchPreferences = pgTable("search_preferences", {
	id: integer().primaryKey().generatedByDefaultAsIdentity({ name: "search_preferences_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 2147483647, cache: 1 }),
	includeKeywords: text("include_keywords").array().default([""]).notNull(),
	excludeKeywords: text("exclude_keywords").array().default([""]).notNull(),
	seniorityLevels: text("seniority_levels").array().default([""]).notNull(),
	locations: text().array().default([""]).notNull(),
	remoteRegions: text("remote_regions").array().default([""]).notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	minSalaryIdr: bigint("min_salary_idr", { mode: "number" }),
	enabledSources: text("enabled_sources").array().default([""]).notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	matchSkills: text("match_skills").array(),
	matchSummary: text("match_summary"),
	blockedCompanies: text("blocked_companies").array().default([""]).notNull(),
	coverLetterTemplate: text("cover_letter_template"),
	experienceYears: integer("experience_years"),
});

export const documentChecklist = pgTable("document_checklist", {
	id: integer().primaryKey().generatedByDefaultAsIdentity({ name: "document_checklist_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 2147483647, cache: 1 }),
	docName: text("doc_name").notNull(),
	category: text().notNull(),
	status: text().default('missing').notNull(),
	expiryDate: date("expiry_date"),
	localNote: text("local_note"),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	check("document_checklist_category_check", sql`category = ANY (ARRAY['CPNS'::text, 'BUMN'::text, 'General'::text])`),
	check("document_checklist_status_check", sql`status = ANY (ARRAY['missing'::text, 'needs_update'::text, 'ready'::text])`),
]);

export const applications = pgTable("applications", {
	id: integer().primaryKey().generatedByDefaultAsIdentity({ name: "applications_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 2147483647, cache: 1 }),
	jobId: integer("job_id").notNull(),
	stageId: integer("stage_id").notNull(),
	cvVersion: text("cv_version"),
	appliedAt: date("applied_at"),
	deadlineAt: date("deadline_at"),
	nextActionDate: date("next_action_date"),
	nextActionNote: text("next_action_note"),
	stageNotes: text("stage_notes"),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	coverLetter: text("cover_letter"),
}, (table) => [
	foreignKey({
			columns: [table.jobId],
			foreignColumns: [jobs.id],
			name: "applications_job_id_fkey"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.stageId],
			foreignColumns: [pipelineStages.id],
			name: "applications_stage_id_fkey"
		}),
	unique("applications_job_id_key").on(table.jobId),
]);

export const scrapeRuns = pgTable("scrape_runs", {
	id: integer().primaryKey().generatedByDefaultAsIdentity({ name: "scrape_runs_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 2147483647, cache: 1 }),
	source: text().notNull(),
	startedAt: timestamp("started_at", { withTimezone: true, mode: 'string' }).notNull(),
	finishedAt: timestamp("finished_at", { withTimezone: true, mode: 'string' }).notNull(),
	status: text().notNull(),
	jobsFound: integer("jobs_found").notNull(),
	newJobsAdded: integer("new_jobs_added").notNull(),
	errorMessage: text("error_message"),
}, (table) => [
	check("scrape_runs_status_check", sql`status = ANY (ARRAY['success'::text, 'partial'::text, 'failed'::text])`),
]);

export const fxRates = pgTable("fx_rates", {
	currency: text().primaryKey().notNull(),
	idrPerUnit: numeric("idr_per_unit").notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
});

export const jobEvents = pgTable("job_events", {
	id: serial().primaryKey().notNull(),
	jobId: integer("job_id").notNull(),
	kind: text().notNull(),
	detail: text(),
	at: timestamp({ withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	index("ix_job_events_at").using("btree", table.at.asc().nullsLast().op("timestamptz_ops")),
	index("ix_job_events_job").using("btree", table.jobId.asc().nullsLast().op("int4_ops")),
	foreignKey({
			columns: [table.jobId],
			foreignColumns: [jobs.id],
			name: "job_events_job_id_fkey"
		}).onDelete("cascade"),
	check("job_events_kind_check", sql`kind = ANY (ARRAY['open'::text, 'save'::text, 'dismiss'::text, 'stage'::text])`),
]);

export const loginAttempts = pgTable("login_attempts", {
	id: integer().primaryKey().generatedByDefaultAsIdentity({ name: "login_attempts_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 2147483647, cache: 1 }),
	client: text().notNull(),
	attemptedAt: timestamp("attempted_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	index("ix_login_attempts_at").using("btree", table.attemptedAt.asc().nullsLast().op("timestamptz_ops")),
]);

export const pageSnapshots = pgTable("page_snapshots", {
	url: text().primaryKey().notNull(),
	name: text().notNull(),
	contentHash: text("content_hash").notNull(),
	text: text().notNull(),
	checkedAt: timestamp("checked_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	changedAt: timestamp("changed_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
});

export const rankerModels = pgTable("ranker_models", {
	id: serial().primaryKey().notNull(),
	trainedAt: timestamp("trained_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	nLabels: integer("n_labels").notNull(),
	weights: jsonb().notNull(),
	metrics: jsonb().notNull(),
});

export const answers = pgTable("answers", {
	id: serial().primaryKey().notNull(),
	question: text().notNull(),
	answer: text().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
});

export const aiDrafts = pgTable("ai_drafts", {
	id: serial().primaryKey().notNull(),
	jobId: integer("job_id").notNull(),
	status: text().default('queued').notNull(),
	jobText: text("job_text").notNull(),
	coverLetter: text("cover_letter"),
	cvSuggestions: jsonb("cv_suggestions"),
	error: text(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
	startedAt: timestamp("started_at", { withTimezone: true, mode: 'string' }),
	finishedAt: timestamp("finished_at", { withTimezone: true, mode: 'string' }),
}, (table) => [
	uniqueIndex("ai_drafts_one_waiting_per_job").using("btree", table.jobId.asc().nullsLast().op("int4_ops")).where(sql`(status = ANY (ARRAY['queued'::text, 'running'::text]))`),
	foreignKey({
			columns: [table.jobId],
			foreignColumns: [jobs.id],
			name: "ai_drafts_job_id_fkey"
		}).onDelete("cascade"),
	check("ai_drafts_status_check", sql`status = ANY (ARRAY['queued'::text, 'running'::text, 'done'::text, 'failed'::text])`),
]);

export const emailSuggestions = pgTable("email_suggestions", {
	id: serial().primaryKey().notNull(),
	messageId: text("message_id").notNull(),
	sender: text().notNull(),
	subject: text().notNull(),
	receivedAt: timestamp("received_at", { withTimezone: true, mode: 'string' }).notNull(),
	kind: text().notNull(),
	applicationId: integer("application_id"),
	status: text().default('pending').notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
	foreignKey({
			columns: [table.applicationId],
			foreignColumns: [applications.id],
			name: "email_suggestions_application_id_fkey"
		}).onDelete("set null"),
	unique("email_suggestions_message_id_key").on(table.messageId),
	check("email_suggestions_kind_check", sql`kind = ANY (ARRAY['received'::text, 'screening'::text, 'assessment'::text, 'interview'::text, 'offer'::text, 'rejected'::text, 'unclear'::text])`),
	check("email_suggestions_status_check", sql`status = ANY (ARRAY['pending'::text, 'accepted'::text, 'ignored'::text])`),
]);
