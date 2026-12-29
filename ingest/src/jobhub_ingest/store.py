"""Postgres access for ingest."""

import json
from dataclasses import asdict

from sqlalchemy import Engine, func, select, text
from sqlalchemy.dialects.postgresql import insert

from . import db
from .filters import Preferences
from .models import Job
from .runner import Run

# Adds what listings state to their stored rows, all in one round trip: a statement per listing
# cost minutes of Actions time. SET expressions all see the old values of `jobs`.
_MORE_SKILLS = "COALESCE(cardinality(jobs.skills), 0) < COALESCE(cardinality(n.skills), 0)"
_FILL = text(f"""
    UPDATE jobs SET
        -- New skills change what the job is embedded from, so the recommender redoes it.
        embedding = CASE WHEN {_MORE_SKILLS} THEN NULL ELSE jobs.embedding END,
        skills = CASE WHEN {_MORE_SKILLS} THEN n.skills ELSE jobs.skills END,
        category = CASE WHEN jobs.category IS NULL
                          OR (jobs.category IN ('other', 'software') AND n.category <> 'other')
                        THEN n.category ELSE jobs.category END,
        -- The live listing has the full text: what it states beats an earlier guess from the
        -- stored snippet, and its silence changes nothing.
        min_years = COALESCE(n.min_years, jobs.min_years),
        max_years = CASE WHEN n.min_years IS NULL THEN jobs.max_years ELSE n.max_years END,
        -- Without any text, "no" is only inferred from the years: it may fill a gap, not replace.
        fresh_grad = CASE WHEN n.fresh_grad IS TRUE OR n.has_text
                          THEN COALESCE(n.fresh_grad, jobs.fresh_grad)
                          ELSE COALESCE(jobs.fresh_grad, n.fresh_grad) END,
        -- Boards extend deadlines. The same job on another board can close on another day.
        deadline_at = CASE WHEN jobs.source = n.source AND jobs.source_job_id = n.source_job_id
                           THEN COALESCE(n.deadline_at, jobs.deadline_at)
                           ELSE jobs.deadline_at END
    FROM jsonb_to_recordset(CAST(:items AS jsonb)) AS n(
        id integer, dedupe_hash text, source text, source_job_id text, category text,
        min_years integer, max_years integer, fresh_grad boolean, skills text[], has_text boolean,
        deadline_at timestamptz)
    WHERE jobs.id = n.id OR jobs.dedupe_hash = n.dedupe_hash
       OR (jobs.source = n.source AND jobs.source_job_id = n.source_job_id)
""")
# A company that lists the same job again gets a new row; the old one gives up its hash and keeps
# its application and history. Another board's copy of the old listing went up within days of it,
# so only a listing posted at least a week later counts, and only one never stored before.
_RETIRE_REPOSTED = text("""
    UPDATE jobs SET
        dedupe_hash = jobs.dedupe_hash || ':' || jobs.id,
        -- Out of the feed: the new row takes its place.
        feed_status = CASE WHEN jobs.feed_status = 'new' THEN 'dismissed'
                           ELSE jobs.feed_status END
    FROM jsonb_to_recordset(CAST(:items AS jsonb)) AS n(
        dedupe_hash text, source text, source_job_id text, posted_at timestamptz)
    WHERE jobs.dedupe_hash = n.dedupe_hash
      AND n.source_job_id IS NOT NULL
      AND COALESCE(jobs.posted_at, jobs.created_at) < now() - interval '30 days'
      AND COALESCE(jobs.posted_at, jobs.created_at) <= n.posted_at - interval '7 days'
      AND NOT EXISTS (SELECT 1 FROM jobs known
                      WHERE known.source = n.source AND known.source_job_id = n.source_job_id)
""")
_REQUIREMENTS = ("category", "min_years", "max_years", "fresh_grad", "skills")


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
        """Inserts jobs not seen before (by hash or source id) and returns those.

        A job listed again after its stored listing turned 30 days old counts as not seen.
        """
        if not jobs:
            return []
        keys = {"dedupe_hash", "source", "source_job_id", "posted_at"}
        listed = [job.model_dump(mode="json", include=keys) for job in jobs]
        statement = (
            insert(db.jobs)
            .values([job.model_dump() for job in jobs])
            .on_conflict_do_nothing()
            .returning(db.jobs.c.dedupe_hash, db.jobs.c.source, db.jobs.c.source_job_id)
        )
        with self.engine.begin() as connection:
            connection.execute(_RETIRE_REPOSTED, {"items": json.dumps(listed)})
            inserted = {tuple(row) for row in connection.execute(statement)}
        added = []
        for job in jobs:
            # Of two batch entries with the same hash, only one row was written: a repost, say,
            # and not the old listing that is still up beside it.
            key = (job.dedupe_hash, job.source, job.source_job_id)
            if key in inserted:
                inserted.remove(key)
                added.append(job)
        return added

    def fill_requirements(self, jobs: list[Job]) -> None:
        """Adds the details these listings state to the rows already stored for them."""
        keys = ("dedupe_hash", "source", "source_job_id", "deadline_at", *_REQUIREMENTS)
        self.save_requirements([
            job.model_dump(mode="json", include=set(keys))
            | {"has_text": bool(job.description_snippet)}
            for job in jobs
        ])

    def unread_jobs(self) -> list[dict]:
        """Rows never read for requirements: older ones, Quick Add and extension clips."""
        j = db.jobs
        with self.engine.connect() as connection:
            rows = connection.execute(
                select(j.c.id, j.c.title, j.c.description_snippet, j.c.seniority)
                .where(j.c.category.is_(None))
            ).mappings()
            return [dict(row) for row in rows]

    def save_requirements(self, found: list[dict]) -> None:
        if not found:
            return
        with self.engine.begin() as connection:
            connection.execute(_FILL, {"items": json.dumps(found)})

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
