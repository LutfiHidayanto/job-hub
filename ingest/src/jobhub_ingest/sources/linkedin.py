"""LinkedIn public (logged-out) job search, via the Apify Actor datasiphon/linkedin-jobs-scraper.

LinkedIn answers a plain request with 429 and the project never logs in, so a third-party
Actor reads the guest pages instead. It costs $0.002 per job on Apify's Free plan ($5 a month,
no overage possible), so the number of results asked for is capped hard below. The only things
sent to Apify are the search terms.
"""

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
TIMEOUT = 290  # seconds; Apify ends a synchronous call at 300

_REMOTE = re.compile(r"\b(wfh|remote|work from home)\b", re.IGNORECASE)


def fetch(client: httpx.Client):
    token = os.environ.get("APIFY_TOKEN")
    if not token:
        raise RuntimeError("APIFY_TOKEN is not set")
    seen: set[str] = set()
    asked = 0
    for term in TERMS:
        count = min(PER_SEARCH, MAX_TOTAL - asked)
        if count <= 0:
            break
        asked += count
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
        for item in response.json():
            if item["jobId"] not in seen:
                seen.add(item["jobId"])
                yield partial(parse, item)


def _work_mode(item: dict) -> str:
    # LinkedIn says only "Indonesia" for jobs without a city.
    country_only = item.get("location", "").strip().lower() == "indonesia"
    return "remote" if country_only or _REMOTE.search(item["title"]) else "onsite"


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
        posted_at=item.get("postedDate"),
    )


SOURCE = Source("linkedin", fetch, daily=True)
