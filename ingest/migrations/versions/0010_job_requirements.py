"""job requirements: category, years of experience, fresh graduates, skills

Revision ID: 0010
Revises: 0009
"""

from alembic import op

revision = "0010"
down_revision = "0009"
branch_labels = None
depends_on = None

# NULL means the listing did not say (or the job has not been read yet).
JOB_COLUMNS = {
    "category": "TEXT",
    "min_years": "INTEGER",
    "max_years": "INTEGER",
    "fresh_grad": "BOOLEAN",
    "skills": "TEXT[]",
}


def upgrade() -> None:
    for name, kind in JOB_COLUMNS.items():
        op.execute(f"ALTER TABLE jobs ADD COLUMN {name} {kind}")
    op.execute("ALTER TABLE search_preferences ADD COLUMN experience_years INTEGER")


def downgrade() -> None:
    op.execute("ALTER TABLE search_preferences DROP COLUMN experience_years")
    for name in reversed(JOB_COLUMNS):
        op.execute(f"ALTER TABLE jobs DROP COLUMN {name}")
