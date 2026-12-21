"""https://glints.com search pages. The first 30 results of each search sit in the page's JSON.

Glints has no pagination without its logged-in API, so each keyword gets one page, limited to
listings updated in the past week.
"""

import time
from functools import partial

import httpx

from ..models import RawJob
from ..runner import Source
from .nextdata import page_props

URL = "https://glints.com/id/opportunities/jobs/explore"
KEYWORDS = [
    "software engineer",
    "web developer",
    "frontend developer",
    "backend developer",
    "fullstack developer",
    "mobile developer",
    "qa engineer",
    "devops",
    "data analyst",
    "data engineer",
    "it support",
    "management trainee it",
    "pranata komputer",
]
DELAY = 2.0  # seconds between pages

_WORK_MODES = {"REMOTE": "remote", "HYBRID": "hybrid"}


def fetch(client: httpx.Client):
    seen: set[str] = set()
    for number, keyword in enumerate(KEYWORDS):
        if number:
            time.sleep(DELAY)
        params = {"keyword": keyword, "country": "ID", "lastUpdated": "PAST_WEEK"}
        response = client.get(URL, params=params)
        response.raise_for_status()
        for item in page_props(response.text)["initialJobs"]["jobsInPage"]:
            # Searches overlap a lot.
            if item["id"] not in seen:
                seen.add(item["id"])
                yield partial(parse, item)


def _location(item: dict) -> str:
    place = item["location"]
    # The listing's district, then its city and province.
    parents = [p["name"] for p in place.get("parents") or [] if p.get("level") in (2, 3)]
    return ", ".join([place["name"], *parents])


def parse(item: dict) -> RawJob:
    pay = next((s for s in item.get("salaries") or [] if s.get("salaryMode") == "MONTH"), {})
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
    )


SOURCE = Source("glints", fetch)
