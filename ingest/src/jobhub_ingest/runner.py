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
        for parse in source.fetch(client):
            found += 1
            try:
                jobs.append(normalize(parse(), rates))
            except Exception as error:
                errors.append(_describe(error))
        added = store.add_new_jobs([job for job in jobs if matches(job, prefs)])
        status = "success" if not errors else "partial" if jobs else "failed"
    except Exception as error:
        log.exception("source %s failed", source.name)
        errors.append(_describe(error))
        status = "failed"
    message = f"{len(errors)} error(s), first: {errors[0]}" if errors else None
    store.record_run(
        Run(source.name, started, datetime.now(UTC), status, found, len(added), message)
    )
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
