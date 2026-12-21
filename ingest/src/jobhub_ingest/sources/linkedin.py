"""LinkedIn public (logged-out) job search, via the Apify Actor datasiphon/linkedin-jobs-scraper.

LinkedIn answers a plain request with 429 and the project never logs in, so a third-party
Actor reads the guest pages instead. It costs $0.002 per job on Apify's Free plan ($5 a month,
no overage possible), so the number of results asked for is capped hard below. The only things
sent to Apify are the search terms.
"""

import logging
import os
import re
from functools import partial

import httpx

from ..models import RawJob
from ..runner import Source

ACTOR = "datasiphon~linkedin-jobs-scraper"
URL = f"https://api.apify.com/v2/acts/{ACTOR}/run-sync-get-dataset-items"
TERMS = [
    "software engineer", "web developer", "backend developer", "frontend developer",
    "fullstack developer", "mobile developer", "qa engineer", "devops engineer",
    "data analyst", "data engineer", "it support",
]
PER_SEARCH = 5
MAX_TOTAL = 55  # results asked for per run, about $0.11
# Past 24 hours, not a week: results come in LinkedIn's relevance order, so a wider window would
# mostly buy the same top listings again every day. A failed run is reported by the health alert.
TIMEOUT = 290  # seconds; Apify ends a synchronous call at 300

log = logging.getLogger(__name__)
_REMOTE = re.compile(r"\b(wfh|remote|work from home)\b", re.IGNORECASE)


def fetch(client: httpx.Client):
    token = os.environ.get("APIFY_TOKEN")
    if not token:
        raise RuntimeError("APIFY_TOKEN is not set")
    seen: set[str] = set()
    asked = 0
    failure: Exception | None = None
    for term in TERMS:
        count = min(PER_SEARCH, MAX_TOTAL - asked)
        if count <= 0:
            break
        asked += count
        try:
            response = client.post(
                URL,
                headers={"Authorization": f"Bearer {token}"},
                json={
                    "keywords": term,
                    "location": "Indonesia",
                    "datePosted": "past_24h",
                    "experienceLevels": ["internship", "entry"],
                    "maxResults": count,
                    "scrapeDetails": False,
                    "expandSearch": False,
                },
                timeout=TIMEOUT,
            )
            response.raise_for_status()
            items = response.json()
        except Exception as error:
            # One bad search must not cost the rest, which are paid for one by one.
            log.warning("LinkedIn search %r failed: %s", term, error)
            failure = failure or error
            continue
        for item in items:
            job_id = item.get("jobId")
            if job_id and job_id not in seen:
                seen.add(job_id)
                yield partial(parse, item)
    if failure:
        raise failure


def _work_mode(item: dict) -> str:
    # A location of just "Indonesia" doesn't say remote, so only the title does.
    return "remote" if _REMOTE.search(item["title"]) else "onsite"


def parse(item: dict) -> RawJob:
    return RawJob(
        source=SOURCE.name,
        source_job_id=item["jobId"],
        title=item["title"],
        company=item["company"],
        apply_url=item["jobUrl"],
        track="id_private",
        work_mode=_work_mode(item),
        location=item.get("location"),
        posted_at=item.get("postedDate") or None,
    )


SOURCE = Source("linkedin", fetch, daily=True)
