"""recommender: job embeddings and scores, the match profile, feedback events, ranker models

Needs the pgvector extension (available on Neon). Backfilled events carry the job's created_at,
so their order is only roughly right; real events (web app) are exact.

Revision ID: 0007
Revises: 0006
"""

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB

revision = "0007"
down_revision = "0006"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("CREATE EXTENSION IF NOT EXISTS vector")
    op.execute("ALTER TABLE jobs ADD COLUMN embedding vector(384)")
    op.execute("ALTER TABLE jobs ADD COLUMN match_score REAL")
    op.execute("ALTER TABLE jobs ADD COLUMN match_reasons TEXT[]")
    op.execute("ALTER TABLE jobs ADD COLUMN restriction_note TEXT")
    op.execute("ALTER TABLE search_preferences ADD COLUMN match_skills TEXT[]")
    op.execute("ALTER TABLE search_preferences ADD COLUMN match_summary TEXT")

    op.create_table(
        "job_events",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column(
            "job_id",
            sa.Integer,
            sa.ForeignKey("jobs.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "kind",
            sa.Text,
            sa.CheckConstraint(
                "kind IN ('open', 'save', 'dismiss', 'stage')", name="job_events_kind_check"
            ),
            nullable=False,
        ),
        # For a stage event, the stage name the application moved to.
        sa.Column("detail", sa.Text),
        sa.Column("at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    op.create_index("ix_job_events_job", "job_events", ["job_id"])
    op.create_index("ix_job_events_at", "job_events", ["at"])

    op.create_table(
        "ranker_models",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column(
            "trained_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()
        ),
        sa.Column("n_labels", sa.Integer, nullable=False),
        sa.Column("weights", JSONB, nullable=False),
        sa.Column("metrics", JSONB, nullable=False),
    )

    op.execute(
        "INSERT INTO job_events (job_id, kind, at) "
        "SELECT id, CASE feed_status WHEN 'saved' THEN 'save' ELSE 'dismiss' END, created_at "
        "FROM jobs WHERE feed_status IN ('saved', 'dismissed')"
    )


def downgrade() -> None:
    op.drop_table("ranker_models")
    op.drop_table("job_events")
    for column in ("match_skills", "match_summary"):
        op.execute(f"ALTER TABLE search_preferences DROP COLUMN {column}")
    for column in ("embedding", "match_score", "match_reasons", "restriction_note"):
        op.execute(f"ALTER TABLE jobs DROP COLUMN {column}")
    # The vector extension stays: dropping it could remove someone else's columns.
