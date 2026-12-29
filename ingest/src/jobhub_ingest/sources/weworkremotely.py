"""We Work Remotely category RSS feeds; the title is "Company: Title"."""

import logging
import xml.etree.ElementTree as ET
from email.utils import parsedate_to_datetime
from functools import partial

import httpx

from ..models import RawJob
from ..runner import Source

log = logging.getLogger(__name__)
# The combined remote-programming-jobs feed stopped updating, so read each category.
URL = "https://weworkremotely.com/categories/remote-{}-jobs.rss"
CATEGORIES = [
    "back-end-programming",
    "front-end-programming",
    "full-stack-programming",
    "devops-sysadmin",
]


def fetch(client: httpx.Client):
    seen = set()
    failure: Exception | None = None
    for category in CATEGORIES:
        try:
            response = client.get(URL.format(category))
            response.raise_for_status()
            feed = ET.fromstring(response.content)
        except (httpx.HTTPError, ET.ParseError) as error:
            # One broken category must not cost the others.
            log.warning("We Work Remotely %s failed: %s", category, error)
            failure = failure or error
            continue
        for item in feed.iter("item"):
            guid = item.findtext("guid")
            if guid not in seen:
                seen.add(guid)
                yield partial(parse, item)
    if failure:
        raise failure


def parse(item: ET.Element) -> RawJob:
    company, separator, title = (item.findtext("title") or "").partition(": ")
    if not separator:
        raise ValueError(f"title is not 'Company: Title': {company!r}")
    region = item.findtext("region")
    posted = item.findtext("pubDate")
    url = item.findtext("guid")
    return RawJob(
        source=SOURCE.name,
        source_job_id=url,
        title=title,
        company=company,
        apply_url=url,
        location=region,
        regions=[region] if region else [],
        posted_at=parsedate_to_datetime(posted) if posted else None,
        description=item.findtext("description"),
    )


SOURCE = Source("weworkremotely", fetch)
