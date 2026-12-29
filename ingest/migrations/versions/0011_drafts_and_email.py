"""AI drafts and stage suggestions from email

Revision ID: 0011
Revises: 0010
"""

from alembic import op

revision = "0011"
down_revision = "0010"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Queued by the web app, written by the worker on the user's PC.
    op.execute(
        """
        CREATE TABLE ai_drafts (
            id SERIAL PRIMARY KEY,
            job_id INTEGER NOT NULL REFERENCES jobs (id) ON DELETE CASCADE,
            status TEXT NOT NULL DEFAULT 'queued'
                CHECK (status IN ('queued', 'running', 'done', 'failed')),
            job_text TEXT NOT NULL,
            cover_letter TEXT,
            cv_suggestions JSONB,
            error TEXT,
            created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
            started_at TIMESTAMPTZ,
            finished_at TIMESTAMPTZ
        )
        """
    )
    # A second tap on "Draft with AI" must not queue a second run.
    op.execute(
        "CREATE UNIQUE INDEX ai_drafts_one_waiting_per_job ON ai_drafts (job_id) "
        "WHERE status IN ('queued', 'running')"
    )
    # No email bodies: only what is needed to show and decide a suggestion.
    op.execute(
        """
        CREATE TABLE email_suggestions (
            id SERIAL PRIMARY KEY,
            message_id TEXT NOT NULL UNIQUE,
            sender TEXT NOT NULL,
            subject TEXT NOT NULL,
            received_at TIMESTAMPTZ NOT NULL,
            kind TEXT NOT NULL CHECK (kind IN
                ('received', 'screening', 'assessment', 'interview', 'offer', 'rejected',
                 'unclear')),
            application_id INTEGER REFERENCES applications (id) ON DELETE SET NULL,
            status TEXT NOT NULL DEFAULT 'pending'
                CHECK (status IN ('pending', 'accepted', 'ignored')),
            created_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )
        """
    )


def downgrade() -> None:
    op.execute("DROP TABLE email_suggestions")
    op.execute("DROP TABLE ai_drafts")
