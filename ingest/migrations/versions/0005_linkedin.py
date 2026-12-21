"""turn on the LinkedIn source

Downgrade removes it even where it was already on before the upgrade.

Revision ID: 0005
Revises: 0004
"""

from alembic import op

revision = "0005"
down_revision = "0004"
branch_labels = None
depends_on = None

NEW = "ARRAY['linkedin']"


def upgrade() -> None:
    op.execute(
        "UPDATE search_preferences SET enabled_sources = enabled_sources || "
        f"ARRAY(SELECT s FROM unnest({NEW}) AS s WHERE s <> ALL (enabled_sources))"
    )


def downgrade() -> None:
    op.execute(
        "UPDATE search_preferences SET enabled_sources = "
        f"ARRAY(SELECT s FROM unnest(enabled_sources) AS s WHERE s <> ALL ({NEW}))"
    )
