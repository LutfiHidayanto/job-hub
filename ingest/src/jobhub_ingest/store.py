"""Postgres access for ingest."""

from dataclasses import asdict

from sqlalchemy import Engine, func, select
from sqlalchemy.dialects.postgresql import insert

from . import db
from .filters import Preferences
from .models import Job
from .runner import Run


class DbStore:
    def __init__(self, engine: Engine):
        self.engine = engine

    def load_preferences(self) -> Preferences:
        with self.engine.connect() as connection:
            row = connection.execute(select(db.search_preferences).limit(1)).mappings().one()
        return Preferences.model_validate(dict(row))

    def load_rates(self) -> dict[str, float]:
        with self.engine.connect() as connection:
            rows = connection.execute(select(db.fx_rates.c.currency, db.fx_rates.c.idr_per_unit))
            return {currency: float(rate) for currency, rate in rows}

    def save_rates(self, rates: dict[str, float]) -> None:
        statement = insert(db.fx_rates).values(
            [{"currency": c, "idr_per_unit": r} for c, r in rates.items()]
        )
        statement = statement.on_conflict_do_update(
            index_elements=["currency"],
            set_={"idr_per_unit": statement.excluded.idr_per_unit, "updated_at": func.now()},
        )
        with self.engine.begin() as connection:
            connection.execute(statement)

    def add_new_jobs(self, jobs: list[Job]) -> list[Job]:
        """Inserts jobs not seen before (by hash or source id) and returns those."""
        if not jobs:
            return []
        statement = (
            insert(db.jobs)
            .values([job.model_dump() for job in jobs])
            .on_conflict_do_nothing()
            .returning(db.jobs.c.dedupe_hash)
        )
        with self.engine.begin() as connection:
            inserted = set(connection.execute(statement).scalars())
        # pop: of two batch entries with the same hash, only one row was written.
        by_hash = {job.dedupe_hash: job for job in reversed(jobs)}
        return [by_hash.pop(h) for h in list(by_hash) if h in inserted]

    def record_run(self, run: Run) -> None:
        with self.engine.begin() as connection:
            connection.execute(db.scrape_runs.insert().values(asdict(run)))
