"""https://glints.com search pages. The first 30 results of each search sit in the page's JSON.

Glints has no pagination without its logged-in API, so each keyword gets one page, limited to
listings updated in the past week.
"""

import logging
import time
from functools import partial

import httpx

from ..extract import MAX_YEARS
from ..models import RawJob
from ..runner import Source
from .nextdata import KEYWORDS, page_props

URL = "https://glints.com/id/opportunities/jobs/explore"
log = logging.getLogger(__name__)
DELAY = 2.0  # seconds between pages

_WORK_MODES = {"REMOTE": "remote", "HYBRID": "hybrid"}


def fetch(client: httpx.Client):
    seen: set[str] = set()
    failure: Exception | None = None
    for number, keyword in enumerate(KEYWORDS):
        if number:
            time.sleep(DELAY)
        params = {"keyword": keyword, "country": "ID", "lastUpdated": "PAST_WEEK"}
        try:
            response = client.get(URL, params=params)
            response.raise_for_status()
            items = page_props(response.text)["initialJobs"]["jobsInPage"]
        except Exception as error:
            # One bad page (a 503, say) must not cost the other searches.
            log.warning("Glints search %r failed: %s", keyword, error)
            failure = failure or error
            continue
        for item in items:
            # Searches overlap a lot.
            if item["id"] not in seen:
                seen.add(item["id"])
                yield partial(parse, item)
    if failure:
        raise failure


def _location(item: dict) -> str:
    place = item["location"]
    # The listing's district, then its city and province.
    parents = [p["name"] for p in place.get("parents") or [] if p.get("level") in (2, 3)]
    return ", ".join(dict.fromkeys([place["name"], *parents]))


def parse(item: dict) -> RawJob:
    pay = next((s for s in item.get("salaries") or [] if s.get("salaryMode") == "MONTH"), {})
    low, high = item.get("minYearsOfExperience"), item.get("maxYearsOfExperience")
    return RawJob(
        source=SOURCE.name,
        source_job_id=item["id"],
        title=item["title"],
        company=item["company"]["name"],
        apply_url=f"https://glints.com/id/opportunities/jobs/{item['id']}",
        track="id_private",
        work_mode=_WORK_MODES.get(item.get("workArrangementOption"), "onsite"),
        location=_location(item),
        seniority="Intern" if item.get("type") == "INTERNSHIP" else None,
        salary_min=pay.get("minAmount"),
        salary_max=pay.get("maxAmount"),
        salary_currency=pay.get("CurrencyCode"),
        salary_period="month" if pay else None,
        # Listings are refreshed in place, so the last update is the best date there is.
        posted_at=item.get("updatedAt"),
        category=(item.get("hierarchicalJobCategory") or {}).get("name"),
        skills=[s["skill"]["name"] for s in item.get("skills") or []],
        min_years=low,
        # Glints writes 50 (or so) when there is no upper limit.
        max_years=high if high is not None and high <= MAX_YEARS else None,
    )


SOURCE = Source("glints", fetch)
