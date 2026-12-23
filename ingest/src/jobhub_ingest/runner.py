"""Runs the sources one by one. A failing source is logged and never stops the others."""

import logging
from collections.abc import Callable, Iterable
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Protocol

import httpx

from .filters import Preferences, matches
from .models import Job, RawJob
from .normalize import normalize

log = logging.getLogger(__name__)


@dataclass
class Source:
    name: str
    # Yields a callable per listing, so one malformed item can't sink the whole feed.
    fetch: Callable[[httpx.Client], Iterable[Callable[[], RawJob]]]
    # Slow or paid sources run once a day (JOBHUB_DAILY=1), not in the 6-hourly run.
    daily: bool = False


@dataclass
class Run:
    source: str
    started_at: datetime
    finished_at: datetime
    status: str
    jobs_found: int
    new_jobs_added: int
    error_message: str | None


class Store(Protocol):
    def add_new_jobs(self, jobs: list[Job]) -> list[Job]: ...

    def fill_requirements(self, jobs: list[Job]) -> None: ...

    def record_run(self, run: Run) -> None: ...


def _describe(error: Exception) -> str:
    return f"{type(error).__name__}: {error}"[:500]


def run_source(
    source: Source,
    client: httpx.Client,
    store: Store,
    prefs: Preferences,
    rates: dict[str, float],
) -> list[Job]:
    started = datetime.now(UTC)
    found, errors, added = 0, [], []
    try:
        jobs = []
        try:
            for parse in source.fetch(client):
                found += 1
                try:
                    jobs.append(normalize(parse(), rates))
                except Exception as error:
                    errors.append(_describe(error))
        except Exception as error:
            # Keep what was parsed before the feed broke (e.g. a 429 on page 2).
            log.exception("source %s stopped early", source.name)
            errors.insert(0, _describe(error))
        added = store.add_new_jobs([job for job in jobs if matches(job, prefs)])
        # Rows already stored may lack details this listing states. Never part of `added`,
        # which is what gets announced.
        new = {job.dedupe_hash for job in added}
        try:
            store.fill_requirements([job for job in jobs if job.dedupe_hash not in new])
        except Exception:
            # The new jobs are stored; missing details are no reason to call the source broken.
            log.exception("could not update job details from %s", source.name)
        status = "success" if not errors else "partial" if jobs else "failed"
    except Exception as error:
        log.exception("source %s failed", source.name)
        errors.append(_describe(error))
        status = "failed"
    message = f"{len(errors)} error(s), first: {errors[0]}" if errors else None
    try:
        store.record_run(
            Run(source.name, started, datetime.now(UTC), status, found, len(added), message)
        )
    except Exception:
        log.exception("could not record the run of %s", source.name)
    return added


def run_all(
    sources: list[Source],
    client: httpx.Client,
    store: Store,
    prefs: Preferences,
    rates: dict[str, float],
) -> list[Job]:
    """Returns the newly added jobs, for alerting."""
    added = []
    for source in sources:
        if source.name in prefs.enabled_sources:
            added += run_source(source, client, store, prefs, rates)
    return added
