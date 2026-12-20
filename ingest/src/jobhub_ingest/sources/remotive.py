"""https://remotive.com/api/remote-jobs (one request; jobs are 24 h delayed)."""

from datetime import UTC, datetime
from functools import partial

import httpx

from ..models import RawJob
from ..runner import Source

URL = "https://remotive.com/api/remote-jobs"


def fetch(client: httpx.Client):
    response = client.get(URL)
    response.raise_for_status()
    for item in response.json()["jobs"]:
        yield partial(parse, item)


def parse(item: dict) -> RawJob:
    posted = item.get("publication_date")
    return RawJob(
        source=SOURCE.name,
        source_job_id=str(item["id"]),
        title=item["title"],
        company=item["company_name"],
        apply_url=item["url"],
        regions=[
            r.strip() for r in (item.get("candidate_required_location") or "").split(",")
            if r.strip()
        ],
        # Free text such as "$14/hour" or "OTE $25k - $35k", so it isn't converted.
        salary_raw=item.get("salary") or None,
        posted_at=datetime.fromisoformat(posted).replace(tzinfo=UTC) if posted else None,
        description=item.get("description"),
    )


SOURCE = Source("remotive", fetch)
