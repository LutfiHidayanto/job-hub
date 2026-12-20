"""initial schema and seed data

Revision ID: 0001
Revises:
"""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import ARRAY

revision = "0001"
down_revision = None
branch_labels = None
depends_on = None


def _id():
    return sa.Column("id", sa.Integer, sa.Identity(), primary_key=True)


def _timestamp(name):
    return sa.Column(name, sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now())


def _text_array(name):
    return sa.Column(name, ARRAY(sa.Text), nullable=False, server_default=sa.text("'{}'"))


def upgrade() -> None:
    op.create_table(
        "jobs",
        _id(),
        sa.Column("dedupe_hash", sa.Text, nullable=False, unique=True),
        sa.Column("source", sa.Text, nullable=False),
        sa.Column("source_job_id", sa.Text),
        sa.Column("track", sa.Text, nullable=False),
        sa.Column("title", sa.Text, nullable=False),
        sa.Column("company", sa.Text, nullable=False),
        sa.Column("location", sa.Text),
        sa.Column("geo_eligibility", sa.Text),
        sa.Column("work_mode", sa.Text),
        sa.Column("timezone_overlap", sa.Boolean),
        sa.Column("seniority", sa.Text),
        sa.Column("hiring_type", sa.Text),
        sa.Column("salary_raw", sa.Text),
        sa.Column("salary_monthly_idr", sa.BigInteger),
        sa.Column("deadline_at", sa.DateTime(timezone=True)),
        sa.Column("posted_at", sa.DateTime(timezone=True)),
        sa.Column("apply_url", sa.Text, nullable=False),
        sa.Column("description_snippet", sa.Text),
        sa.Column("feed_status", sa.Text, nullable=False, server_default="new"),
        _timestamp("created_at"),
        sa.UniqueConstraint("source", "source_job_id"),
        sa.CheckConstraint("track IN ('remote', 'id_private', 'cpns_bumn')"),
        sa.CheckConstraint("feed_status IN ('new', 'saved', 'dismissed')"),
    )
    op.create_index("ix_jobs_feed", "jobs", ["feed_status", "posted_at"])

    stages = op.create_table(
        "pipeline_stages",
        _id(),
        sa.Column("name", sa.Text, nullable=False, unique=True),
        sa.Column("position", sa.Integer, nullable=False),
    )
    op.create_table(
        "applications",
        _id(),
        sa.Column(
            "job_id",
            sa.Integer,
            sa.ForeignKey("jobs.id", ondelete="CASCADE"),
            nullable=False,
            unique=True,
        ),
        sa.Column("stage_id", sa.Integer, sa.ForeignKey("pipeline_stages.id"), nullable=False),
        sa.Column("cv_version", sa.Text),
        sa.Column("applied_at", sa.Date),
        sa.Column("deadline_at", sa.Date),
        sa.Column("next_action_date", sa.Date),
        sa.Column("next_action_note", sa.Text),
        sa.Column("stage_notes", sa.Text),
        _timestamp("updated_at"),
    )
    preferences = op.create_table(
        "search_preferences",
        _id(),
        _text_array("include_keywords"),
        _text_array("exclude_keywords"),
        _text_array("seniority_levels"),
        _text_array("locations"),
        _text_array("remote_regions"),
        sa.Column("min_salary_idr", sa.BigInteger),
        _text_array("enabled_sources"),
        _timestamp("updated_at"),
    )
    documents = op.create_table(
        "document_checklist",
        _id(),
        sa.Column("doc_name", sa.Text, nullable=False),
        sa.Column("category", sa.Text, nullable=False),
        sa.Column("status", sa.Text, nullable=False, server_default="missing"),
        sa.Column("expiry_date", sa.Date),
        sa.Column("local_note", sa.Text),
        _timestamp("updated_at"),
        sa.CheckConstraint("category IN ('CPNS', 'BUMN', 'General')"),
        sa.CheckConstraint("status IN ('missing', 'needs_update', 'ready')"),
    )
    op.create_table(
        "scrape_runs",
        _id(),
        sa.Column("source", sa.Text, nullable=False),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("finished_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("status", sa.Text, nullable=False),
        sa.Column("jobs_found", sa.Integer, nullable=False),
        sa.Column("new_jobs_added", sa.Integer, nullable=False),
        sa.Column("error_message", sa.Text),
        sa.CheckConstraint("status IN ('success', 'partial', 'failed')"),
    )
    op.create_table(
        "fx_rates",
        sa.Column("currency", sa.Text, primary_key=True),
        sa.Column("idr_per_unit", sa.Numeric, nullable=False),
        _timestamp("updated_at"),
    )

    names = ["Saved", "Applied", "Screening", "Assessment", "Interview", "Offer", "Rejected",
             "Ghosted"]
    op.bulk_insert(stages, [{"name": n, "position": i} for i, n in enumerate(names)])

    op.bulk_insert(
        preferences,
        [
            {
                "include_keywords": [
                    "Software Engineer", "Software Developer", "Fullstack Developer",
                    "Frontend Developer", "Backend Developer", "Web Developer",
                    "Mobile Developer", "QA Engineer", "DevOps", "Data Analyst", "Data Engineer",
                    "IT Support", "IT Management Trainee", "ODP IT", "Pranata Komputer",
                    "Analis Sistem Informasi",
                ],
                "exclude_keywords": [],
                "seniority_levels": ["intern", "fresh_graduate", "junior"],
                "locations": ["Jakarta", "Yogyakarta", "Central Java", "West Java", "East Java",
                              "Bandung", "Surabaya", "Semarang"],
                "remote_regions": ["id", "apac", "global"],
                "enabled_sources": ["himalayas", "jobicy", "remotive", "remoteok",
                                    "weworkremotely"],
            }
        ],
    )

    general = ["KTP", "KK", "Ijazah", "Transkrip Nilai", "Sertifikat Akreditasi Kampus/Prodi",
               "SKCK", "Pas Foto (latar merah/biru)", "TOEFL / English certificate"]
    cpns = ["Surat Lamaran", "Surat Pernyataan", "e-Meterai"]
    op.bulk_insert(
        documents,
        [{"doc_name": n, "category": "General"} for n in general]
        + [{"doc_name": n, "category": "CPNS"} for n in cpns],
    )


def downgrade() -> None:
    for table in ["applications", "jobs", "pipeline_stages", "search_preferences",
                  "document_checklist", "scrape_runs", "fx_rates"]:
        op.drop_table(table)
