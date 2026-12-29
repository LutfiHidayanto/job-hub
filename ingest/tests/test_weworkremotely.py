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


@pytest.mark.parametrize("broken", [httpx.Response(503), httpx.Response(200, content=b"<rss>")])
def test_one_broken_category_does_not_lose_the_others(broken):
    def flaky(request):
        name = request.url.path.split("remote-")[1]
        if name.startswith(CATEGORIES[0]):
            return broken
        return feed(ITEM.format(title="Acme: Developer", slug=name))(request)

    items = iter(SOURCE.fetch(client(flaky)))
    assert len([next(items) for _ in CATEGORIES[1:]]) == len(CATEGORIES) - 1
    with pytest.raises((httpx.HTTPStatusError, SyntaxError)):
        next(items)
