"""Daily digest: upcoming deadlines and next actions, expiring documents, failing sources."""

import logging
import os
from datetime import date, datetime, timedelta, timezone

import httpx
from sqlalchemy import Connection, func, select
from sqlalchemy.dialects.postgresql import distinct_on

from . import db
from .discord import SOURCE_NAMES, DiscordError, post, text_messages

WIB = timezone(timedelta(hours=7))
SOON = timedelta(days=3)
FOUND_LATELY = timedelta(days=14)
EXPIRY_WARNING = timedelta(days=30)
CLOSED_STAGES = ["Rejected", "Ghosted"]


def _application_lines(connection: Connection, today: date) -> list[str]:
    a, j, s = db.applications, db.jobs, db.pipeline_stages
    rows = connection.execute(
        select(
            j.c.title, j.c.company, j.c.source, j.c.apply_url,
            a.c.deadline_at, j.c.deadline_at.label("job_deadline"),
            a.c.next_action_date, a.c.next_action_note, a.c.applied_at,
        )
        .select_from(a.join(j).join(s))
        .where(s.c.name.not_in(CLOSED_STAGES))
    )
    due = []
    for row in rows:
        source = SOURCE_NAMES.get(row.source, row.source)
        # <> around the link stops Discord from adding a preview.
        job = f"{row.title} at {row.company} ({source}: <{row.apply_url}>)"
        deadline = row.deadline_at or (row.job_deadline and row.job_deadline.astimezone(WIB).date())
        # A deadline is over once applied or passed, but a missed next action is still to do.
        if deadline and not row.applied_at and today <= deadline <= today + SOON:
            due.append((deadline, f"• {deadline} deadline: {job}"))
        action = row.next_action_date
        if action and action <= today + SOON:
            overdue = " (overdue)" if action < today else ""
            note = row.next_action_note or "next action"
            due.append((action, f"• {action}{overdue} {note}: {job}"))
    return [line for _, line in sorted(due)]


def _document_lines(connection: Connection, today: date) -> list[str]:
    d = db.document_checklist
    rows = connection.execute(
        select(d.c.doc_name, d.c.expiry_date)
        .where(d.c.expiry_date <= today + EXPIRY_WARNING)
        .order_by(d.c.expiry_date)
    )
    return [
        f"• {name}: {'expired' if expiry < today else 'expires'} {expiry}"
        for name, expiry in rows
    ]


def _source_lines(connection: Connection, now: datetime) -> list[str]:
    r = db.scrape_runs
    enabled = connection.execute(
        select(db.search_preferences.c.enabled_sources).limit(1)
    ).scalar_one()
    latest = connection.execute(
        select(r.c.source, r.c.status, r.c.jobs_found, r.c.error_message)
        .where(r.c.started_at >= now - timedelta(hours=24))
        .ext(distinct_on(r.c.source))
        .order_by(r.c.source, r.c.started_at.desc())
    )
    runs = {row.source: row for row in latest}
    # A source that never finds anything is not broken; one that did until lately is.
    found = dict(tuple(row) for row in connection.execute(
        select(r.c.source, func.max(r.c.jobs_found))
        .where(r.c.started_at >= now - FOUND_LATELY, r.c.jobs_found > 0)
        .group_by(r.c.source)
    ))
    lines = []
    for source in enabled:
        name = SOURCE_NAMES.get(source, source)
        if source not in runs:
            lines.append(f"• {name}: no run in the last 24 hours")
        elif runs[source].status == "failed":
            lines.append(f"• {name} failed: {(runs[source].error_message or '')[:200]}")
        elif runs[source].jobs_found == 0 and source in found:
            before = f"it found {found[source]} within the last {FOUND_LATELY.days} days"
            lines.append(f"• {name} returned no listings ({before})")
    # The CPNS/BUMN page watchers are not in the Settings list.
    for source, run in runs.items():
        if source.startswith("watch-") and run.status == "failed":
            lines.append(f"• {source} failed: {(run.error_message or '')[:200]}")
    return lines


def build(connection: Connection, now: datetime) -> list[str]:
    today = now.astimezone(WIB).date()
    sections = [
        ("Deadlines and next actions", _application_lines(connection, today)),
        ("Documents", _document_lines(connection, today)),
        ("Sources", _source_lines(connection, now)),
    ]
    lines = [f"**Job Hub digest, {today}**"]
    for heading, items in sections:
        if items:
            lines += [f"__{heading}__", *items]
    if len(lines) == 1:
        lines.append("All clear: nothing due and every source ran.")
    return lines


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")
    logging.getLogger("httpx").setLevel(logging.WARNING)
    url = os.environ.get("DATABASE_URL")
    webhook = os.environ.get("DISCORD_WEBHOOK_DEADLINES")
    if not url or not webhook:
        raise SystemExit("jobhub-digest: DATABASE_URL and DISCORD_WEBHOOK_DEADLINES must be set")
    with db.make_engine(url).connect() as connection:
        lines = build(connection, datetime.now(WIB))
    try:
        with httpx.Client(timeout=30) as client:
            for message in text_messages(lines):
                post(client, webhook, message)
    except DiscordError as error:
        raise SystemExit(f"jobhub-digest: {error}") from None
    logging.getLogger(__name__).info("digest sent")
