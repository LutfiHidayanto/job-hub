"""the apply kit: an application email, a cover letter, a template and an answer bank

Revision ID: 0009
Revises: 0008
"""

from alembic import op

revision = "0009"
down_revision = "0008"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("ALTER TABLE jobs ADD COLUMN apply_email TEXT")
    op.execute("ALTER TABLE applications ADD COLUMN cover_letter TEXT")
    op.execute("ALTER TABLE search_preferences ADD COLUMN cover_letter_template TEXT")
    op.execute(
        """
        CREATE TABLE answers (
            id SERIAL PRIMARY KEY,
            question TEXT NOT NULL,
            answer TEXT NOT NULL,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )
        """
    )


def downgrade() -> None:
    op.execute("DROP TABLE answers")
    op.execute("ALTER TABLE search_preferences DROP COLUMN cover_letter_template")
    op.execute("ALTER TABLE applications DROP COLUMN cover_letter")
    op.execute("ALTER TABLE jobs DROP COLUMN apply_email")
