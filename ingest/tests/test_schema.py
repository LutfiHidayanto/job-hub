import io
import re
from contextlib import redirect_stdout
from pathlib import Path

from alembic import command
from alembic.config import Config

from jobhub_ingest import db

ROOT = Path(__file__).resolve().parents[1]


def render_migration_sql() -> str:
    buffer = io.StringIO()
    config = Config(str(ROOT / "alembic.ini"), stdout=buffer)
    with redirect_stdout(buffer):
        command.upgrade(config, "head", sql=True)
    return buffer.getvalue()


def test_migration_creates_every_table_and_column_the_code_knows():
    sql = render_migration_sql()
    for table in db.metadata.tables.values():
        block = sql.split(f"CREATE TABLE {table.name} (")[1].split(";")[0]
        columns = {line.split()[0] for line in block.splitlines() if line.strip()}
        # Columns added by a later migration.
        columns |= set(re.findall(rf"ALTER TABLE {table.name} ADD COLUMN (\w+)", sql))
        for column in table.columns:
            assert column.name in columns, f"{table.name}.{column.name}"


def test_migration_seeds_defaults():
    sql = render_migration_sql()
    for expected in ["Ghosted", "Software Engineer", "e-Meterai"]:
        assert expected in sql


def test_neon_urls_use_psycopg():
    assert db.database_url("postgresql://u:p@h/d") == "postgresql+psycopg://u:p@h/d"
    assert db.database_url("postgres://h/d") == "postgresql+psycopg://h/d"
    assert db.database_url("postgresql+psycopg://h/d") == "postgresql+psycopg://h/d"


def test_migration_turns_on_the_indonesian_sources_without_doubling_them():
    sql = render_migration_sql()
    assert "ARRAY['glints', 'kalibrr', 'dealls']" in sql
    assert "WHERE s <> ALL (enabled_sources)" in sql


def test_migration_turns_on_kitalulus():
    assert "ARRAY['kitalulus']" in render_migration_sql()


def test_migration_turns_on_linkedin():
    assert "ARRAY['linkedin']" in render_migration_sql()


def test_migration_creates_the_page_snapshots_table():
    block = render_migration_sql().split("CREATE TABLE page_snapshots (")[1].split(");")[0]
    for column in ("url TEXT NOT NULL", "content_hash TEXT NOT NULL", "text TEXT NOT NULL"):
        assert column in block
    assert "PRIMARY KEY (url)" in block


def test_migration_adds_the_recommender_columns_and_extension():
    sql = render_migration_sql()
    assert "CREATE EXTENSION IF NOT EXISTS vector" in sql
    for column in (
        "embedding vector(384)",
        "match_score REAL",
        "match_reasons TEXT[]",
        "restriction_note TEXT",
    ):
        assert f"ALTER TABLE jobs ADD COLUMN {column}" in sql
    for column in ("match_skills TEXT[]", "match_summary TEXT"):
        assert f"ALTER TABLE search_preferences ADD COLUMN {column}" in sql


def test_migration_creates_job_events_that_follow_their_job():
    block = render_migration_sql().split("CREATE TABLE job_events (")[1].split(");")[0]
    assert "job_id INTEGER NOT NULL" in block
    assert "REFERENCES jobs (id) ON DELETE CASCADE" in block
    for kind in ("open", "save", "dismiss", "stage"):
        assert f"'{kind}'" in block


def test_migration_creates_ranker_models():
    block = render_migration_sql().split("CREATE TABLE ranker_models (")[1].split(");")[0]
    for column in ("n_labels INTEGER NOT NULL", "weights JSONB NOT NULL", "metrics JSONB NOT NULL"):
        assert column in block


def test_migration_backfills_save_and_dismiss_events_once():
    sql = render_migration_sql()
    assert "INSERT INTO job_events" in sql
    assert "feed_status IN ('saved', 'dismissed')" in sql


def test_migration_adds_blocked_companies_with_seed_words():
    sql = render_migration_sql()
    assert "ALTER TABLE search_preferences ADD COLUMN blocked_companies TEXT[]" in sql
    block = sql.split("blocked_companies = ")[1].split(";")[0]
    for word in ("pialang", "sekuritas", "berjangka", "broker", "brokerage", "forex"):
        assert f"'{word}'" in block


def test_migration_adds_the_apply_kit_columns_and_answers_table():
    sql = render_migration_sql()
    assert "ALTER TABLE jobs ADD COLUMN apply_email TEXT" in sql
    assert "ALTER TABLE applications ADD COLUMN cover_letter TEXT" in sql
    assert "ALTER TABLE search_preferences ADD COLUMN cover_letter_template TEXT" in sql
    block = sql.split("CREATE TABLE answers (")[1].split(";")[0]
    for column in ("question TEXT NOT NULL", "answer TEXT NOT NULL", "updated_at"):
        assert column in block


def test_migration_adds_job_requirements_as_unstated_by_default():
    sql = render_migration_sql()
    for column in (
        "category TEXT",
        "min_years INTEGER",
        "max_years INTEGER",
        "fresh_grad BOOLEAN",
        "skills TEXT[]",
    ):
        # NULL means "not stated", so no default and no NOT NULL.
        assert f"ALTER TABLE jobs ADD COLUMN {column};" in sql
    assert "ALTER TABLE search_preferences ADD COLUMN experience_years INTEGER;" in sql
