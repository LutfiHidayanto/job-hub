import json
from pathlib import Path

import httpx
import pytest
from feeds import client, jobs

from jobhub_ingest.sources import glints
from jobhub_ingest.sources.glints import SOURCE

FIXTURE = json.loads((Path(__file__).parent / "fixtures" / "glints.json").read_text("utf8"))


def page(data=FIXTURE) -> httpx.Response:
    html = f'<html><script id="__NEXT_DATA__" type="application/json">{json.dumps(data)}</script>'
    return httpx.Response(200, text=html)


@pytest.fixture(autouse=True)
def no_delay(monkeypatch):
    monkeypatch.setattr(glints, "DELAY", 0)


def test_parses_the_listings(monkeypatch):
    monkeypatch.setattr(glints, "KEYWORDS", ["software engineer"])
    remote, onsite, hybrid, unpaid, intern = jobs(SOURCE, lambda request: page())

    assert (remote.track, remote.work_mode) == ("id_private", "remote")
    assert remote.geo_eligibility == "id"
    assert remote.location == "Menteng, Jakarta Pusat, DKI Jakarta"
    assert remote.salary_monthly_idr == 3_650_000
    assert remote.apply_url.startswith("https://glints.com/id/opportunities/jobs/b78541fb-")
    assert (onsite.work_mode, onsite.geo_eligibility) == ("onsite", "onsite")
    assert hybrid.work_mode == "hybrid"
    assert unpaid.salary_monthly_idr is None
    assert intern.seniority == "intern"


def test_asks_for_one_page_per_keyword_and_skips_repeats(monkeypatch):
    monkeypatch.setattr(glints, "KEYWORDS", ["backend developer", "junior developer"])
    asked = []

    def feed(request):
        asked.append(dict(request.url.params))
        return page()

    found = jobs(SOURCE, feed)
    assert [p["keyword"] for p in asked] == ["backend developer", "junior developer"]
    assert all(p["country"] == "ID" and p["lastUpdated"] == "PAST_WEEK" for p in asked)
    assert len(found) == 5  # the second page repeats the first


def test_a_page_without_the_data_fails_loudly(monkeypatch):
    monkeypatch.setattr(glints, "KEYWORDS", ["x"])
    with pytest.raises(ValueError, match="__NEXT_DATA__"):
        jobs(SOURCE, lambda request: httpx.Response(200, text="<html>blocked</html>"))


def test_one_failed_search_does_not_cost_the_others(monkeypatch):
    monkeypatch.setattr(glints, "KEYWORDS", ["first", "second"])

    def feed(request):
        if request.url.params["keyword"] == "first":
            return httpx.Response(503)
        return page()

    got = []
    with pytest.raises(httpx.HTTPStatusError):
        for parse in SOURCE.fetch(client(feed)):
            got.append(parse())
    assert len(got) == 5  # the second search's listings were still read
