"""https://jobicy.com/api/jobs (last 7 days, cursor pages of 100)."""

from functools import partial

import httpx

from ..models import RawJob
from ..runner import Source

URL = "https://jobicy.com/api/jobs"
MAX_PAGES = 5


def fetch(client: httpx.Client):
    params = {"geo": "apac,anywhere", "count": 100}
    for _ in range(MAX_PAGES):
        response = client.get(URL, params=params)
        response.raise_for_status()
        data = response.json()
        for item in data["jobs"]:
            yield partial(parse, item)
        if not data.get("nextCursor"):
            break
        params = params | {"cursor": data["nextCursor"]}


def _level(stated: str | None) -> str | None:
    """"Entry-Level, Junior" counts as junior; "Midweight" means mid."""
    if stated and "Junior" in stated:
        return "Junior"
    return "Mid" if stated == "Midweight" else stated


def parse(item: dict) -> RawJob:
    return RawJob(
        source=SOURCE.name,
        source_job_id=str(item["id"]),
        title=item["jobTitle"],
        company=item["companyName"],
        apply_url=item["url"],
        regions=[r.strip() for r in (item.get("jobGeo") or "").split(",") if r.strip()],
        seniority=_level(item.get("jobLevel")),
        salary_min=item.get("salaryMin"),
        salary_max=item.get("salaryMax"),
        salary_currency=item.get("salaryCurrency"),
        salary_period=item.get("salaryPeriod"),
        posted_at=item.get("pubDate"),
        description=item.get("jobDescription"),
    )


SOURCE = Source("jobicy", fetch)
