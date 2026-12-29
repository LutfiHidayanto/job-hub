"""Watches public CPNS/BUMN pages and reports when new text appears on them.

None of these portals publishes a job list as data, so each run fetches a few pages, keeps their
visible text, and sends the lines that are new since the last run to the #cpns-bumn channel.
A page seen for the first time is only stored.
"""

import hashlib
import logging
from collections import Counter
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Protocol

import httpx
from selectolax.lexbor import LexborHTMLParser

from .discord import text_messages
from .runner import Run

log = logging.getLogger(__name__)

MAX_TEXT = 100_000  # characters per page; a longer page is an error, not a silent cut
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
    # What to store once the alert has gone out.
    content_hash: str = ""
    text: str = ""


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
    text = "\n".join(line for line in lines if line)
    if len(text) > MAX_TEXT:
        # Cutting it would hide new lines at the bottom.
        raise ValueError(f"page text is too long to compare ({len(text)} characters)")
    return text


def changed_lines(old: str, new: str) -> list[str]:
    """Lines the new text has more often than the old one, so a second "Dibuka" counts."""
    extra = Counter(new.splitlines()) - Counter(old.splitlines())
    lines = []
    for line in reversed(new.splitlines()):
        if extra[line] > 0:
            extra[line] -= 1
            lines.append(line)
    return lines[::-1]


def check(client: httpx.Client, store: Store, watch: Watch) -> Change | None:
    """The page's news since the last run, or None.

    A first look and a page that only lost text are stored at once. A page with new lines is
    not: commit() stores it after the alert went out, so a failed alert is tried again next run.
    """
    response = client.get(watch.url)
    response.raise_for_status()
    text = extract_text(response.text, watch.selector)
    content_hash = hashlib.sha256(text.encode()).hexdigest()
    before = store.get_snapshot(watch.url)
    if not text and before and before[1]:
        # Storing it would report the whole page as new once it is back.
        raise ValueError("the page came back empty")
    if before and before[0] == content_hash:
        store.save_snapshot(watch, content_hash, text, changed=False)
        return None
    new_lines = changed_lines(before[1], text) if before else []
    if not new_lines:
        store.save_snapshot(watch, content_hash, text, changed=False)
        return None
    return Change(watch, new_lines, content_hash, text)


def commit(store: Store, changes: list[Change]) -> None:
    """Stores the new text of pages whose change has been reported."""
    for change in changes:
        store.save_snapshot(change.watch, change.content_hash, change.text, changed=True)


def run_watches(client: httpx.Client, store: Store, watches: list[Watch]) -> list[Change]:
    """Checks each page; one that fails is recorded and never stops the others."""
    changes = []
    for watch in watches:
        started = datetime.now(UTC)
        change, error = None, None
        try:
            change = check(client, store, watch)
        except Exception as exc:
            log.exception("watch %s failed", watch.name)
            error = f"{type(exc).__name__}: {exc}"[:500]
        if change:
            changes.append(change)
        run = Run(
            f"watch-{watch.name}", started, datetime.now(UTC),
            "failed" if error else "success", 0 if error else 1, 1 if change else 0, error,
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
