import httpx
import pytest
from feeds import client, jobs

from jobhub_ingest.sources.weworkremotely import CATEGORIES, SOURCE

ITEM = """<item>
<title>{title}</title>
<region>Anywhere in the World</region>
<description>&lt;p&gt;Build things&lt;/p&gt;</description>
<pubDate>Sat, 21 Nov 2026 18:31:16 +0000</pubDate>
<guid>https://weworkremotely.com/remote-jobs/{slug}</guid>
</item>"""


def feed(*items):
    body = f"<rss><channel>{''.join(items)}</channel></rss>"
    return lambda request: httpx.Response(200, content=body.encode())


def test_splits_company_and_title_once_across_categories():
    seen = []
    handler = feed(ITEM.format(title="Acme: Developer: Platform", slug="a"))

    def record(request):
        seen.append(str(request.url))
        return handler(request)

    [job] = jobs(SOURCE, record)
    assert len(seen) == len(CATEGORIES)
    assert (job.company, job.title) == ("Acme", "Developer: Platform")
    assert (job.geo_eligibility, job.description_snippet) == ("global", "Build things")
    assert job.apply_url == job.source_job_id == "https://weworkremotely.com/remote-jobs/a"
    assert job.posted_at.day == 21


def test_a_title_without_a_company_only_fails_that_item():
    bad = ITEM.format(title="No company here", slug="b")
    good = ITEM.format(title="Acme: Developer", slug="c")
    first, second = SOURCE.fetch(client(feed(bad, good)))
    with pytest.raises(ValueError):
        first()
    assert second().company == "Acme"
