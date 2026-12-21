import json
from pathlib import Path

import httpx
import pytest
from feeds import client, jobs

from jobhub_ingest.sources import dealls
from jobhub_ingest.sources.dealls import SOURCE

FIXTURE = json.loads((Path(__file__).parent / "fixtures" / "dealls.json").read_text("utf8"))


@pytest.fixture(autouse=True)
def one_term(monkeypatch):
    monkeypatch.setattr(dealls, "DELAY", 0)
    monkeypatch.setattr(dealls, "TERMS", ["developer"])


def test_parses_the_listings():
    onsite, hybrid, remote, intern, unpaid = jobs(
        SOURCE, lambda r: httpx.Response(200, json=FIXTURE)
    )

    assert (onsite.track, onsite.work_mode, onsite.geo_eligibility) == (
        "id_private", "onsite", "onsite")
    assert onsite.location == "Jakarta Selatan"
    assert onsite.apply_url.startswith("https://dealls.com/loker/") and "~" in onsite.apply_url
    assert onsite.salary_monthly_idr is None
    assert hybrid.work_mode == "hybrid"
    assert (remote.work_mode, remote.geo_eligibility) == ("remote", "id")
    assert remote.salary_monthly_idr == 17_500_000
    assert intern.seniority == "intern"
    assert unpaid.title == "Product Development Lead"


def test_follows_the_pages_and_skips_repeats_and_other_countries(monkeypatch):
    monkeypatch.setattr(dealls, "TERMS", ["developer", "engineer"])
    docs = FIXTURE["data"]["docs"]
    abroad = docs[0] | {"id": "abroad", "country": {"name": "Singapore"}}
    asked = []

    def feed(request):
        params = dict(request.url.params)
        asked.append((params["search"], params["page"]))
        body = {"docs": [docs[0], abroad], "totalPages": 2 if params["page"] == "1" else 2}
        return httpx.Response(200, json={"data": body})

    found = jobs(SOURCE, feed)
    assert asked == [("developer", "1"), ("developer", "2"), ("engineer", "1"), ("engineer", "2")]
    assert len(found) == 1  # repeats and the Singapore job are dropped


def test_one_failed_search_does_not_cost_the_others(monkeypatch):
    monkeypatch.setattr(dealls, "TERMS", ["first", "second"])

    def feed(request):
        if request.url.params["search"] == "first":
            return httpx.Response(503)
        return httpx.Response(200, json=FIXTURE)

    got = []
    with pytest.raises(httpx.HTTPStatusError):
        for parse in SOURCE.fetch(client(feed)):
            got.append(parse())
    assert len(got) == 5
