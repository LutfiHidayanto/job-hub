import json
from contextlib import contextmanager

from factories import raw_job
from sqlalchemy.dialects import postgresql

from jobhub_ingest.normalize import normalize
from jobhub_ingest.store import DbStore


class FakeEngine:
    """Captures the statement and answers as if Postgres inserted `inserted`."""

    def __init__(self, inserted):
        self.inserted, self.sql = inserted, []

    @contextmanager
    def begin(self):
        yield self

    def execute(self, statement, params=None):
        self.params = params
        self.sql.append(str(statement.compile(dialect=postgresql.dialect())))
        return self

    def scalars(self):
        return self.inserted


def test_add_new_jobs_returns_only_inserted_rows_once():
    first = normalize(raw_job(source="a"), {})
    twin = normalize(raw_job(source="b"), {})
    old = normalize(raw_job(company="Other"), {})
    engine = FakeEngine(inserted=[first.dedupe_hash])
    assert DbStore(engine).add_new_jobs([first, twin, old]) == [first]
    assert "ON CONFLICT DO NOTHING" in engine.sql[0]


def test_add_new_jobs_with_nothing_to_add_skips_the_database():
    assert DbStore(None).add_new_jobs([]) == []


def test_fill_requirements_only_updates_and_never_blanks_what_is_known():
    engine = FakeEngine(inserted=[])
    DbStore(engine).fill_requirements([normalize(raw_job(description="3+ years of Python"), {})])
    sql = " ".join(engine.sql[0].split())
    assert sql.startswith("UPDATE jobs SET")
    assert "INSERT" not in sql
    # What the live listing states wins over an earlier guess; silence keeps the old value.
    assert "min_years = COALESCE(n.min_years, jobs.min_years)" in sql
    assert "ELSE COALESCE(jobs.fresh_grad, n.fresh_grad)" in sql
    # A vague category is never traded for "other".
    assert "n.category <> 'other'" in sql
    assert "embedding = CASE WHEN" in sql


def test_all_listings_go_in_one_statement():
    engine = FakeEngine(inserted=[])
    jobs = [normalize(raw_job(description="2 years experience"), {}), normalize(raw_job(), {})]
    DbStore(engine).fill_requirements(jobs)
    assert len(engine.sql) == 1
    # "has_text": a "no fresh graduates" guessed from years must not replace a stated "yes".
    assert [item["has_text"] for item in json.loads(engine.params["items"])] == [True, False]


def test_fill_requirements_with_nothing_to_fill_skips_the_database():
    DbStore(None).fill_requirements([])
