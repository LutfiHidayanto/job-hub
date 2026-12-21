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
        self.runs: list[Run] = []  # what this process recorded, for the health check

    def previous_run(self, run: Run) -> tuple[str, int] | None:
        """Status and listing count of the source's run before this one."""
        r = db.scrape_runs
        with self.engine.connect() as connection:
            row = connection.execute(
                select(r.c.status, r.c.jobs_found)
                .where(r.c.source == run.source, r.c.started_at < run.started_at)
                .order_by(r.c.started_at.desc())
                .limit(1)
            ).first()
        return (row.status, row.jobs_found) if row else None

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
        added = []
        for job in jobs:
            # Of two batch entries with the same hash, only one row was written.
            if job.dedupe_hash in inserted:
                inserted.remove(job.dedupe_hash)
                added.append(job)
        return added

    def get_snapshot(self, url: str) -> tuple[str, str] | None:
        """The stored (hash, text) of a watched page."""
        s = db.page_snapshots
        with self.engine.connect() as connection:
            row = connection.execute(
                select(s.c.content_hash, s.c.text).where(s.c.url == url)
            ).first()
        return (row.content_hash, row.text) if row else None

    def save_snapshot(self, watch, content_hash: str, text: str, changed: bool) -> None:
        values = {"name": watch.name, "content_hash": content_hash, "text": text}
        statement = insert(db.page_snapshots).values(url=watch.url, **values)
        update = values | {"checked_at": func.now()}
        if changed:
            update["changed_at"] = func.now()
        statement = statement.on_conflict_do_update(index_elements=["url"], set_=update)
        with self.engine.begin() as connection:
            connection.execute(statement)

    def record_run(self, run: Run) -> None:
        with self.engine.begin() as connection:
            connection.execute(db.scrape_runs.insert().values(asdict(run)))
        self.runs.append(run)
