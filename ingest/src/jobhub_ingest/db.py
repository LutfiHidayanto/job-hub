"""Table definitions and the engine factory. Alembic (migrations/) owns the real schema."""

from sqlalchemy import (
    BigInteger,
    Boolean,
    Column,
    Date,
    DateTime,
    Engine,
    Float,
    ForeignKey,
    Integer,
    MetaData,
    Numeric,
    Table,
    Text,
    create_engine,
    func,
)
from sqlalchemy.dialects.postgresql import ARRAY, JSONB

metadata = MetaData()


def _id() -> Column:
    return Column("id", Integer, primary_key=True)


def _timestamp(name: str) -> Column:
    return Column(name, DateTime(timezone=True), nullable=False, server_default=func.now())


jobs = Table(
    "jobs",
    metadata,
    _id(),
    Column("dedupe_hash", Text, nullable=False),
    Column("source", Text, nullable=False),
    Column("source_job_id", Text),
    Column("track", Text, nullable=False),
    Column("title", Text, nullable=False),
    Column("company", Text, nullable=False),
    Column("location", Text),
    Column("geo_eligibility", Text),
    Column("work_mode", Text),
    Column("timezone_overlap", Boolean),
    Column("seniority", Text),
    Column("hiring_type", Text),
    Column("salary_raw", Text),
    Column("salary_monthly_idr", BigInteger),
    Column("deadline_at", DateTime(timezone=True)),
    Column("posted_at", DateTime(timezone=True)),
    Column("apply_url", Text, nullable=False),
    Column("description_snippet", Text),
    Column("feed_status", Text, nullable=False, server_default="new"),
    _timestamp("created_at"),
    # Written by the recommender (recsys/), which also owns the `embedding vector(384)` column.
    Column("match_score", Float),
    Column("match_reasons", ARRAY(Text)),
    Column("restriction_note", Text),
    # The email to apply to, when the listing asks for applications by email (typed in the web app).
    Column("apply_email", Text),
    # What the listing asks for; NULL means it did not say. Filled by extract.py.
    Column("category", Text),
    Column("min_years", Integer),
    Column("max_years", Integer),
    Column("fresh_grad", Boolean),
    Column("skills", ARRAY(Text)),
)

pipeline_stages = Table(
    "pipeline_stages",
    metadata,
    _id(),
    Column("name", Text, nullable=False),
    Column("position", Integer, nullable=False),
)

applications = Table(
    "applications",
    metadata,
    _id(),
    Column("job_id", ForeignKey("jobs.id"), nullable=False),
    Column("stage_id", ForeignKey("pipeline_stages.id"), nullable=False),
    Column("cv_version", Text),
    Column("applied_at", Date),
    Column("deadline_at", Date),
    Column("next_action_date", Date),
    Column("next_action_note", Text),
    Column("stage_notes", Text),
    Column("cover_letter", Text),
    _timestamp("updated_at"),
)

search_preferences = Table(
    "search_preferences",
    metadata,
    _id(),
    Column("include_keywords", ARRAY(Text), nullable=False),
    Column("exclude_keywords", ARRAY(Text), nullable=False),
    Column("seniority_levels", ARRAY(Text), nullable=False),
    Column("locations", ARRAY(Text), nullable=False),
    Column("remote_regions", ARRAY(Text), nullable=False),
    Column("min_salary_idr", BigInteger),
    Column("enabled_sources", ARRAY(Text), nullable=False),
    _timestamp("updated_at"),
    # The match profile the recommender scores against (Settings in the web app).
    Column("match_skills", ARRAY(Text)),
    Column("match_summary", Text),
    # Companies to warn about: an entry matches when all its words are in the company name.
    Column("blocked_companies", ARRAY(Text), nullable=False, server_default="{}"),
    # {company} and {title} are filled in when a cover letter is made from it.
    Column("cover_letter_template", Text),
    # The user's own years of experience, compared with what a job asks for.
    Column("experience_years", Integer),
)

document_checklist = Table(
    "document_checklist",
    metadata,
    _id(),
    Column("doc_name", Text, nullable=False),
    Column("category", Text, nullable=False),
    Column("status", Text, nullable=False, server_default="missing"),
    Column("expiry_date", Date),
    Column("local_note", Text),
    _timestamp("updated_at"),
)

scrape_runs = Table(
    "scrape_runs",
    metadata,
    _id(),
    Column("source", Text, nullable=False),
    Column("started_at", DateTime(timezone=True), nullable=False),
    Column("finished_at", DateTime(timezone=True), nullable=False),
    Column("status", Text, nullable=False),
    Column("jobs_found", Integer, nullable=False),
    Column("new_jobs_added", Integer, nullable=False),
    Column("error_message", Text),
)

page_snapshots = Table(
    "page_snapshots",
    metadata,
    Column("url", Text, primary_key=True),
    Column("name", Text, nullable=False),
    Column("content_hash", Text, nullable=False),
    Column("text", Text, nullable=False),
    _timestamp("checked_at"),
    _timestamp("changed_at"),
)

fx_rates = Table(
    "fx_rates",
    metadata,
    Column("currency", Text, primary_key=True),
    Column("idr_per_unit", Numeric, nullable=False),
    _timestamp("updated_at"),
)

# Used by the web app only, to limit password guessing.
login_attempts = Table(
    "login_attempts",
    metadata,
    _id(),
    Column("client", Text, nullable=False),
    _timestamp("attempted_at"),
)


# Written by the web app and read by the recommender; listed here so the schema is in one place.
job_events = Table(
    "job_events",
    metadata,
    _id(),
    Column("job_id", ForeignKey("jobs.id", ondelete="CASCADE"), nullable=False),
    Column("kind", Text, nullable=False),
    Column("detail", Text),
    _timestamp("at"),
)

ranker_models = Table(
    "ranker_models",
    metadata,
    _id(),
    _timestamp("trained_at"),
    Column("n_labels", Integer, nullable=False),
    Column("weights", JSONB, nullable=False),
    Column("metrics", JSONB, nullable=False),
)

# Reusable answers to the questions application forms keep asking (the web app edits these).
answers = Table(
    "answers",
    metadata,
    _id(),
    Column("question", Text, nullable=False),
    Column("answer", Text, nullable=False),
    _timestamp("updated_at"),
)


# Cover letters and CV suggestions: queued by the web app, written by the draft worker.
ai_drafts = Table(
    "ai_drafts",
    metadata,
    _id(),
    Column("job_id", ForeignKey("jobs.id", ondelete="CASCADE"), nullable=False),
    Column("status", Text, nullable=False, server_default="queued"),
    Column("job_text", Text, nullable=False),
    Column("cover_letter", Text),
    Column("cv_suggestions", JSONB),
    Column("error", Text),
    _timestamp("created_at"),
    Column("started_at", DateTime(timezone=True)),
    Column("finished_at", DateTime(timezone=True)),
)

# Stage moves suggested by email, for the user to confirm (web app only; no email bodies).
email_suggestions = Table(
    "email_suggestions",
    metadata,
    _id(),
    Column("message_id", Text, nullable=False),
    Column("sender", Text, nullable=False),
    Column("subject", Text, nullable=False),
    Column("received_at", DateTime(timezone=True), nullable=False),
    Column("kind", Text, nullable=False),
    Column("application_id", ForeignKey("applications.id", ondelete="SET NULL")),
    Column("status", Text, nullable=False, server_default="pending"),
    _timestamp("created_at"),
)


def database_url(url: str) -> str:
    """Neon hands out postgresql:// URLs; SQLAlchemy would pick psycopg2 for those."""
    for prefix in ("postgresql://", "postgres://"):
        if url.startswith(prefix):
            return "postgresql+psycopg://" + url.removeprefix(prefix)
    return url


def make_engine(url: str) -> Engine:
    return create_engine(database_url(url), pool_pre_ping=True)
