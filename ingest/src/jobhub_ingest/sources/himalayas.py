"""https://himalayas.app/jobs/api/search (20 jobs a page)."""

import logging
from functools import partial

import httpx

from ..models import RawJob
from ..runner import Source

log = logging.getLogger(__name__)
URL = "https://himalayas.app/jobs/api/search"
# country=ID also returns jobs with no location restriction. The entry-level query
# digs further back for the levels that are rare in the general one.
QUERIES = [{}, {"seniority": "Entry-level"}]
PAGES = 5


def fetch(client: httpx.Client):
    seen = set()
    failure: Exception | None = None
    for query in QUERIES:
        for page in range(1, PAGES + 1):
            params = {"country": "ID", "sort": "recent", "page": page} | query
            try:
                response = client.get(URL, params=params)
                response.raise_for_status()
                jobs = response.json()["jobs"]
            except (httpx.HTTPError, ValueError, KeyError) as error:
                # The next search still runs; it finds jobs this one does not.
                log.warning("Himalayas page %d of %s failed: %s", page, query, error)
                failure = failure or error
                break
            if not jobs:
                break
            for item in jobs:
                if item.get("guid") not in seen:
                    seen.add(item.get("guid"))
                    yield partial(parse, item)
    if failure:
        raise failure


def _lowest(levels: list[str]) -> str | None:
    """A job open to several levels counts as the most junior one."""
    for level in ("Entry-level", "Mid-level"):
        if level in levels:
            return level
    return ", ".join(levels) or None


def parse(item: dict) -> RawJob:
    return RawJob(
        source=SOURCE.name,
        source_job_id=item["guid"],
        title=item["title"],
        company=item["companyName"],
        apply_url=item["applicationLink"],
        regions=item.get("locationRestrictions") or [],
        utc_offsets=item.get("timezoneRestrictions") or [],
        seniority=_lowest(item.get("seniority") or []),
        salary_min=item.get("minSalary"),
        salary_max=item.get("maxSalary"),
        salary_currency=item.get("currency"),
        salary_period=item.get("salaryPeriod"),
        posted_at=item.get("pubDate"),
        # expiryDate is a fixed 60 days after posting, not an application deadline.
        description=item.get("description"),
    )


SOURCE = Source("himalayas", fetch)
