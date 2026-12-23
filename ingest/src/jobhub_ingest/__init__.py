"""Fetch every enabled source, store the new matches and log each run."""

import logging
import os
from collections.abc import Mapping, Sequence

import httpx

from . import health, watch
from .backfill import read_unread
from .db import make_engine
from .discord import DiscordError, job_messages, post, text_messages
from .filters import is_blocked_company
from .models import Job
from .money import fetch_rates
from .runner import run_all
from .sources import (
    dealls,
    glints,
    himalayas,
    jobicy,
    kalibrr,
    kitalulus,
    linkedin,
    remoteok,
    remotive,
    weworkremotely,
)
from .store import DbStore

SOURCES = [
    m.SOURCE
    for m in (
        himalayas, jobicy, remotive, remoteok, weworkremotely, glints, kalibrr, dealls, kitalulus,
        linkedin,
    )
]

log = logging.getLogger(__name__)


def current_rates(client: httpx.Client, store: DbStore) -> dict[str, float]:
    """Today's rates, or the last saved ones when they can't be fetched."""
    try:
        rates = fetch_rates(client)
    except Exception:
        log.exception("could not fetch exchange rates, using the saved ones")
        return store.load_rates()
    store.save_rates(rates)
    return rates


# Each track has its own Discord channel.
WEBHOOK_VARIABLES = {
    "remote": "DISCORD_WEBHOOK_REMOTE_IT",
    "id_private": "DISCORD_WEBHOOK_ID_PRIVATE",
}


def alert(
    client: httpx.Client, webhook: str | None, jobs: list[Job], variable: str = "a webhook"
) -> bool:
    """Posts the new jobs; False when Discord refused, since they won't be sent again."""
    if not webhook:
        if jobs:
            log.warning("%s is not set, so %d job(s) get no alert", variable, len(jobs))
        return True
    sent = True
    for message in job_messages(jobs):
        try:
            post(client, webhook, message)
        except DiscordError as error:
            log.error("%s", error)
            sent = False
    return sent


def alert_by_track(
    client: httpx.Client,
    environ: Mapping[str, str],
    jobs: list[Job],
    blocked_companies: Sequence[str] = (),
) -> bool:
    """Sends each track's jobs to that track's channel, skipping blocked companies' jobs.

    A blocked job is still stored; the Feed shows it with a warning.
    """
    jobs = [job for job in jobs if not is_blocked_company(job.company, blocked_companies)]
    sent = True
    for track, variable in WEBHOOK_VARIABLES.items():
        track_jobs = [job for job in jobs if job.track == track]
        sent &= alert(client, environ.get(variable), track_jobs, variable)
    return sent


def alert_changes(client: httpx.Client, webhook: str | None, changes: list[watch.Change]) -> bool:
    """Posts changed CPNS/BUMN pages; True only when they were delivered (or there were none)."""
    if not changes:
        return True
    if not webhook:
        log.warning("DISCORD_WEBHOOK_CPNS_BUMN is not set, %d change(s) unreported", len(changes))
        return False
    try:
        for message in watch.messages(changes):
            post(client, webhook, message)
    except DiscordError as error:
        log.error("%s", error)
        return False
    return True


def report_problems(client: httpx.Client, webhook: str | None, store: DbStore) -> None:
    """Posts newly broken sources to #deadlines-and-health. Never fails the run."""
    try:
        lines = health.problems(store.runs, store.previous_run)
        if not (lines and webhook):
            return
        for message in text_messages(["**Job Hub: source problems**", *lines]):
            post(client, webhook, message)
    except Exception:
        log.exception("could not report source problems")


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")
    # httpx logs full URLs, which would include Discord webhook URLs.
    logging.getLogger("httpx").setLevel(logging.WARNING)
    url = os.environ.get("DATABASE_URL")
    if not url:
        raise SystemExit("jobhub-ingest: DATABASE_URL is not set")
    store = DbStore(make_engine(url))
    with httpx.Client(
        follow_redirects=True, timeout=30, headers={"User-Agent": "jobhub-ingest/0.1"}
    ) as client:
        rates = current_rates(client, store)
        daily = os.environ.get("JOBHUB_DAILY") == "1"
        due = [source for source in SOURCES if source.daily == daily]
        log.info("%s run: %s", "daily" if daily else "regular", ", ".join(s.name for s in due))
        preferences = store.load_preferences()
        added = run_all(due, client, store, preferences, rates)
        log.info("added %d new job(s)", len(added))
        try:
            log.info("read requirements of %d stored job(s)", read_unread(store))
        except Exception:
            log.exception("could not read job requirements")
        sent = alert_by_track(client, os.environ, added, preferences.blocked_companies)
        if not daily:
            changes = watch.run_watches(client, store, watch.WATCHES)
            webhook = os.environ.get("DISCORD_WEBHOOK_CPNS_BUMN")
            if alert_changes(client, webhook, changes):
                watch.commit(store, changes)
            elif webhook:
                sent = False  # Discord refused; the changes stay pending for the next run
        report_problems(client, os.environ.get("DISCORD_WEBHOOK_DEADLINES"), store)
    if not sent:
        raise SystemExit(1)
