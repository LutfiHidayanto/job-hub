"""https://www.kitalulus.com search pages, read in a real browser (its jobs load with JavaScript).

Needs the `browser` extra (Playwright) and `playwright install chromium`, so it runs in the daily
workflow. It is an ordinary headless browser on public pages: no login, no disguise.
"""

import logging
import os
import re
import time
from datetime import UTC, datetime, timedelta
from functools import partial
from urllib.parse import quote

import httpx
from selectolax.lexbor import LexborHTMLParser

from ..models import RawJob
from ..runner import Source
from .nextdata import KEYWORDS

URL = "https://www.kitalulus.com/lowongan"
BASE = "https://www.kitalulus.com"
log = logging.getLogger(__name__)
DELAY = 3.0  # seconds between pages

_MONTHS = {
    "jan": 1, "feb": 2, "mar": 3, "apr": 4, "mei": 5, "jun": 6,
    "jul": 7, "agu": 8, "sep": 9, "okt": 10, "nov": 11, "des": 12,
}
_REMOTE = re.compile(r"\b(wfh|remote|work from home)\b", re.IGNORECASE)


def parse_cards(html: str) -> list[dict]:
    """Every job card on a search page, as plain fields."""
    cards = []
    for link in LexborHTMLParser(html).css("a[href^='/lowongan/detail/']"):
        title = link.css_first("h3")
        # Promotions and banners reuse the link without the job layout.
        details = [p.text(strip=True) for p in link.css("p")]
        if title is None or len(details) < 4:
            continue
        # Company and place come first, salary and date last; the education line between them
        # is optional.
        company, location, salary, posted = details[0], details[1], details[-2], details[-1]
        cards.append({
            "href": link.attributes["href"],
            "title": title.text(strip=True),
            "company": company,
            "location": location,
            "salary": salary,
            "posted": posted,
        })
    return cards


def parse_posted(text: str, now: datetime) -> datetime | None:
    """"Hari ini", "3 hari lalu", "2 minggu lalu" or "12 Des 2026"."""
    text = text.strip().lower()
    if text in ("hari ini", "baru saja"):
        return now
    if text == "kemarin":
        return now - timedelta(days=1)
    if match := re.fullmatch(
        r"(\d{1,3})\+? (detik|menit|jam|hari|minggu|bulan|tahun)(?: yang)? lalu", text
    ):
        unit = {
            "detik": timedelta(seconds=1), "menit": timedelta(minutes=1), "jam": timedelta(hours=1),
            "hari": timedelta(days=1), "minggu": timedelta(weeks=1), "bulan": timedelta(days=30),
            "tahun": timedelta(days=365),
        }
        return now - int(match[1]) * unit[match[2]]
    if match := re.fullmatch(r"(\d{1,2}) ([a-z]{3}) (\d{4})", text):
        month = _MONTHS.get(match[2])
        if month:
            return datetime(int(match[3]), month, int(match[1]), tzinfo=UTC)
    return None


def parse_salary(text: str) -> tuple[int | None, int | None]:
    """"Rp 5.000.000 - Rp 7.000.000" (a month); "Dapat Dinegosiasikan" has no figure."""
    figures = re.findall(r"Rp\.?\s*(\d[\d.]*)", text.replace("\xa0", " "))
    amounts = [int(figure.replace(".", "")) for figure in figures]
    if not amounts:
        return None, None
    return min(amounts), max(amounts)


def parse(card: dict, now: datetime) -> RawJob:
    low, high = parse_salary(card["salary"])
    return RawJob(
        source=SOURCE.name,
        source_job_id=card["href"].rsplit("/", 1)[-1],
        title=card["title"],
        company=card["company"],
        apply_url=BASE + card["href"],
        track="id_private",
        work_mode="remote" if _REMOTE.search(card["title"]) else "onsite",
        location=card["location"],
        salary_min=low,
        salary_max=high,
        salary_currency="IDR" if low else None,
        salary_period="month" if low else None,
        salary_raw=card["salary"] if not low else None,
        posted_at=parse_posted(card["posted"], now),
    )


def fetch(client: httpx.Client):
    # Imported here so the 6-hourly run doesn't need the browser extra.
    from playwright.sync_api import sync_playwright

    now = datetime.now(UTC)
    seen: set[str] = set()
    with sync_playwright() as playwright:
        # JOBHUB_BROWSER_CHANNEL=msedge uses an installed Edge instead of the downloaded Chromium.
        browser = playwright.chromium.launch(channel=os.environ.get("JOBHUB_BROWSER_CHANNEL"))
        try:
            page = browser.new_context(locale="id-ID").new_page()
            failure: Exception | None = None
            for number, keyword in enumerate(KEYWORDS):
                if number:
                    time.sleep(DELAY)
                try:
                    page.goto(f"{URL}?keyword={quote(keyword)}", wait_until="networkidle")
                    cards = parse_cards(page.content())
                except Exception as error:
                    # One slow page must not cost the other keywords.
                    log.warning("KitaLulus search %r failed: %s", keyword, error)
                    failure = failure or error
                    continue
                for card in cards:
                    if card["href"] not in seen:
                        seen.add(card["href"])
                        yield partial(parse, card, now)
            if failure:
                raise failure
        finally:
            browser.close()


SOURCE = Source("kitalulus", fetch, daily=True)
