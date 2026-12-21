"""companies the user doesn't want: the Feed tags their jobs and ingest sends no alerts for them

An entry matches a company name when all its words are in the name. Seeded with the kinds of
firms to avoid; the user edits the list in Settings. Downgrade drops the whole list.

Revision ID: 0008
Revises: 0007
"""

from alembic import op

revision = "0008"
down_revision = "0007"
branch_labels = None
depends_on = None

SEED = "ARRAY['pialang', 'sekuritas', 'berjangka', 'broker', 'brokerage', 'forex']"


def upgrade() -> None:
    op.execute(
        "ALTER TABLE search_preferences ADD COLUMN blocked_companies TEXT[] NOT NULL DEFAULT '{}'"
    )
    op.execute(f"UPDATE search_preferences SET blocked_companies = {SEED}")


def downgrade() -> None:
    op.execute("ALTER TABLE search_preferences DROP COLUMN blocked_companies")
