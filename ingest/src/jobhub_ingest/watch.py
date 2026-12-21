"""Watches public CPNS/BUMN pages and reports when new text appears on them.

None of these portals publishes a job list as data, so each run fetches a few pages, keeps their
visible text, and sends the lines that are new since the last run to the #cpns-bumn channel.
A page seen for the first time is only stored.
"""

import hashlib
import logging
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Protocol

import httpx
from selectolax.lexbor import LexborHTMLParser

from .discord import text_messages
from .runner import Run

log = logging.getLogger(__name__)

MAX_TEXT = 20_000  # characters kept per page
MAX_SHOWN = 8  # new lines named in one alert
LINE_LENGTH = 200


@dataclass(frozen=True)
class Watch:
    name: str
    url: str
    # Only this part of the page counts, for pages whose menus or banners keep changing.
    selector: str | None = None


@dataclass
class Change:
    watch: Watch
    new_lines: list[str]


# Public pages that announce CPNS/BUMN rounds (checked 2026-12-21).
WATCHES = [
    Watch("sscasn", "https://sscasn.bkn.go.id/"),
    Watch("asnkarier", "https://asnkarier.bkn.go.id/"),
    Watch("fhci-agenda", "https://fhcibumn.com/agenda"),
    Watch("bank-mandiri", "https://www.bankmandiri.co.id/web/guest/mandiri-career"),
    Watch("pegadaian", "https://www.pegadaian.co.id/karir"),
]


class Store(Protocol):
    def get_snapshot(self, url: str) -> tuple[str, str] | None: ...

    def save_snapshot(self, watch: Watch, content_hash: str, text: str, changed: bool) -> None: ...

    def record_run(self, run: Run) -> None: ...


def extract_text(html: str, selector: str | None = None) -> str:
    """The page's visible text, one line per block, without scripts or menus."""
    tree = LexborHTMLParser(html)
    tree.strip_tags(["script", "style", "noscript", "svg", "nav", "footer", "form"])
    root = tree.css_first(selector) if selector else tree.body
    if root is None:
        raise ValueError(f"nothing matches {selector!r} (the page layout changed)")
    lines = (" ".join(line.split()) for line in root.text(separator="\n").splitlines())
    return "\n".join(line for line in lines if line)[:MAX_TEXT]


def changed_lines(old: str, new: str) -> list[str]:
    """Lines that are in the new text and were not in the old one."""
    known = set(old.splitlines())
    return [line for line in new.splitlines() if line not in known]


def check(client: httpx.Client, store: Store, watch: Watch) -> list[str]:
    """New lines on the page since the last run; empty for a first look or no news."""
    response = client.get(watch.url)
    response.raise_for_status()
    text = extract_text(response.text, watch.selector)
    content_hash = hashlib.sha256(text.encode()).hexdigest()
    before = store.get_snapshot(watch.url)
    if before and before[0] == content_hash:
        store.save_snapshot(watch, content_hash, text, changed=False)
        return []
    new_lines = changed_lines(before[1], text) if before else []
    store.save_snapshot(watch, content_hash, text, changed=bool(new_lines))
    return new_lines


def run_watches(client: httpx.Client, store: Store, watches: list[Watch]) -> list[Change]:
    """Checks each page; one that fails is recorded and never stops the others."""
    changes = []
    for watch in watches:
        started = datetime.now(UTC)
        new_lines, error = [], None
        try:
            new_lines = check(client, store, watch)
        except Exception as exc:
            log.exception("watch %s failed", watch.name)
            error = f"{type(exc).__name__}: {exc}"[:500]
        if new_lines:
            changes.append(Change(watch, new_lines))
        run = Run(
            f"watch-{watch.name}", started, datetime.now(UTC),
            "failed" if error else "success", 0 if error else 1, 1 if new_lines else 0, error,
        )
        try:
            store.record_run(run)
        except Exception:
            log.exception("could not record the run of watch %s", watch.name)
    return changes


def messages(changes: list[Change]) -> list[dict]:
    lines = ["**Job Hub: CPNS/BUMN pages changed**"]
    for change in changes:
        lines.append(f"__{change.watch.name}__ <{change.watch.url}>")
        shown = change.new_lines[:MAX_SHOWN]
        lines += [f"• {line[:LINE_LENGTH]}" for line in shown]
        if len(change.new_lines) > len(shown):
            lines.append(f"• …and {len(change.new_lines) - len(shown)} more")
    return text_messages(lines)
