"""https://dealls.com, through the public JSON API its own job pages call.

Its catalogue is small and its search is literal, so a few broad terms are searched,
newest first, and filters.matches() does the real selecting.
"""

import logging
import time
from functools import partial

import httpx

from ..models import RawJob
from ..runner import Source

log = logging.getLogger(__name__)
API = "https://api.sejutacita.id/v1/explore-job/job"
TERMS = ["developer", "engineer", "software", "programmer", "data", "machine learning", "ai", "qa",
         "devops", "it support", "management trainee"]
PAGE_SIZE = 50  # the API's maximum is 55
MAX_PAGES = 2
DELAY = 1.0  # seconds between requests

_WORK_MODES = {"remote": "remote", "hybrid": "hybrid"}


def fetch(client: httpx.Client):
    seen: set[str] = set()
    failure: Exception | None = None
    first = True
    for term in TERMS:
        for page in range(1, MAX_PAGES + 1):
            if not first:
                time.sleep(DELAY)
            first = False
            try:
                response = client.get(API, params={
                    "search": term, "page": page, "limit": PAGE_SIZE, "status": "active",
                    "published": "true", "sortParam": "publishedAt", "sortBy": "desc",
                })
                response.raise_for_status()
                data = response.json()["data"]
            except Exception as error:
                # One bad request (a 503, say) must not cost the other searches.
                log.warning("Dealls search %r failed: %s", term, error)
                failure = failure or error
                break
            for item in data["docs"]:
                if item["id"] not in seen and _country(item) in (None, "Indonesia"):
                    seen.add(item["id"])
                    yield partial(parse, item)
            if page >= data["totalPages"]:
                break
    if failure:
        raise failure


def _country(item: dict) -> str | None:
    return (item.get("country") or {}).get("name")


def parse(item: dict) -> RawJob:
    pay = item.get("salaryRange") or {}
    types = item.get("employmentTypes") or []
    return RawJob(
        source=SOURCE.name,
        source_job_id=item["id"],
        title=item["role"],
        company=item["company"]["name"],
        apply_url=f"https://dealls.com/loker/{item['slug']}~{item['company']['slug']}",
        track="id_private",
        work_mode=_WORK_MODES.get(item.get("workplaceType"), "onsite"),
        location=(item.get("city") or {}).get("name"),
        seniority="Intern" if "internship" in types else None,
        salary_min=pay.get("start"),
        salary_max=pay.get("end"),
        salary_currency="IDR" if pay else None,
        salary_period="month" if pay else None,
        posted_at=item.get("publishedAt"),
        skills=[s["name"] for s in item.get("skills") or []],
    )


SOURCE = Source("dealls", fetch)
