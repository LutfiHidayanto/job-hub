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

    def execute(self, statement):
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
