"""turn on the Glints, Kalibrr and Dealls sources

Downgrade removes the three sources even where they were already on before the upgrade.

Revision ID: 0003
Revises: 0002
"""

from alembic import op

revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None

NEW = "ARRAY['glints', 'kalibrr', 'dealls']"


def upgrade() -> None:
    # Appends only the ones missing, so a source the user already turned on isn't doubled.
    op.execute(
        "UPDATE search_preferences SET enabled_sources = enabled_sources || "
        f"ARRAY(SELECT s FROM unnest({NEW}) AS s WHERE s <> ALL (enabled_sources))"
    )


def downgrade() -> None:
    op.execute(
        "UPDATE search_preferences SET enabled_sources = "
        f"ARRAY(SELECT s FROM unnest(enabled_sources) AS s WHERE s <> ALL ({NEW}))"
    )
