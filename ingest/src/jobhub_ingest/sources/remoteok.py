"""https://remoteok.com/api (one request; the first item is a legal notice)."""

from functools import partial

import httpx

from ..models import RawJob
from ..runner import Source

URL = "https://remoteok.com/api"


def fetch(client: httpx.Client):
    response = client.get(URL)
    response.raise_for_status()
    for item in response.json():
        if "legal" not in item:
            yield partial(parse, item)


def parse(item: dict) -> RawJob:
    location = item.get("location") or None
    return RawJob(
        source=SOURCE.name,
        source_job_id=str(item["id"]),
        title=item["position"],
        company=item["company"],
        apply_url=item["url"],
        location=location,
        regions=[location] if location else [],
        # Annual USD; 0 means not given.
        salary_min=item.get("salary_min"),
        salary_max=item.get("salary_max"),
        salary_currency="USD",
        salary_period="year",
        posted_at=item.get("date"),
        description=item.get("description"),
    )


SOURCE = Source("remoteok", fetch)
