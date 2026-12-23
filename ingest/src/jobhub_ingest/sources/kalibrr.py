"""https://www.kalibrr.com search pages: the 15 newest results of each search sit in the JSON."""

import logging
import time
from datetime import datetime, timedelta
from functools import partial

import httpx

from ..models import RawJob
from ..runner import Source
from .nextdata import KEYWORDS, page_props

# The Indonesian domain: kalibrr.com picks the country from the visitor's IP, and GitHub's
# servers (in the US) were shown the Philippines.
URL = "https://www.kalibrr.id/id-ID/home/te/{term}"
log = logging.getLogger(__name__)
DELAY = 2.0  # seconds between pages
# Many listings carry a placeholder closing date a year ahead.
MAX_REAL_DEADLINE = timedelta(days=120)


def fetch(client: httpx.Client):
    seen: set[int] = set()
    failure: Exception | None = None
    for number, keyword in enumerate(KEYWORDS):
        if number:
            time.sleep(DELAY)
        url = URL.format(term=keyword.replace(" ", "-"))
        try:
            response = client.get(url, params={"sort": "Freshness"})
            response.raise_for_status()
            props = page_props(response.text)
            items = props["jobs"]
            # Kalibrr picks the country from the visitor's IP, so log what it decided.
            log.info(
                "Kalibrr %r: %d listings, geo %s",
                keyword, len(items), props.get("geoCountry"),
            )
        except Exception as error:
            # One bad page (a 503, say) must not cost the other searches.
            log.warning("Kalibrr search %r failed: %s", keyword, error)
            failure = failure or error
            continue
        for item in items:
            # Kalibrr also lists Philippine jobs, which aren't open to people in Indonesia.
            if item["id"] not in seen and _country(item) in (None, "Indonesia"):
                seen.add(item["id"])
                yield partial(parse, item)
    if failure:
        raise failure


def _country(item: dict) -> str | None:
    return ((item.get("googleLocation") or {}).get("addressComponents") or {}).get("country")


def _location(item: dict) -> str | None:
    parts = (item.get("googleLocation") or {}).get("addressComponents") or {}
    return ", ".join(p for p in (parts.get("city"), parts.get("region")) if p) or None


def _deadline(item: dict) -> str | None:
    start, end = item.get("activationDate"), item.get("applicationEndDate")
    if not (start and end):
        return None
    try:
        gap = datetime.fromisoformat(end) - datetime.fromisoformat(start)
    except (TypeError, ValueError):
        return None  # a bad date only costs the deadline, not the job
    return end if gap <= MAX_REAL_DEADLINE else None


def _work_mode(item: dict) -> str:
    if item.get("isWorkFromHome"):
        return "remote"
    return "hybrid" if item.get("isHybrid") else "onsite"


def _level(item: dict) -> str | None:
    if item.get("tenure") == "Internship":
        return "Intern"
    return "Fresh graduate" if item.get("isOpenToFreshGrads") else None


def parse(item: dict) -> RawJob:
    # A salary the board doesn't show publicly stays hidden here too.
    hidden = item.get("salaryShown") is False
    low, high = item.get("baseSalary"), item.get("maximumSalary")
    return RawJob(
        source=SOURCE.name,
        source_job_id=str(item["id"]),
        title=item["name"],
        company=item["companyName"],
        apply_url=(
            f"https://www.kalibrr.com/c/{item['company']['code']}/jobs/{item['id']}/{item['slug']}"
        ),
        track="id_private",
        work_mode=_work_mode(item),
        location=_location(item),
        seniority=_level(item),
        salary_min=None if hidden else low,
        salary_max=None if hidden else high,
        salary_currency=item.get("salaryCurrency"),
        salary_period=item.get("salaryInterval"),
        posted_at=item.get("activationDate"),
        deadline_at=_deadline(item),
        description=item.get("description"),
        # False is the default on the board, even for internships, so only True is an answer.
        fresh_grad=True if item.get("isOpenToFreshGrads") else None,
    )


SOURCE = Source("kalibrr", fetch)
