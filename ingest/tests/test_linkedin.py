import json

import httpx
import pytest
from feeds import client as feeds_client
from feeds import jobs

from jobhub_ingest.sources import linkedin
from jobhub_ingest.sources.linkedin import SOURCE


def item(number, **fields):
    base = {
        "jobId": str(number),
        "title": "Software Engineer II",
        "company": "tiket.com",
        "location": "Jakarta, Indonesia",
        "postedDate": "2026-12-19",
        "jobUrl": f"https://id.linkedin.com/jobs/view/software-engineer-{number}",
    }
    return base | fields


@pytest.fixture(autouse=True)
def token(monkeypatch):
    monkeypatch.setenv("APIFY_TOKEN", "test-token")


def test_parses_listings_and_sends_the_search_with_the_token(monkeypatch):
    monkeypatch.setattr(linkedin, "TERMS", ["software engineer"])
    seen = []

    def handler(request):
        seen.append((request.headers["authorization"], json.loads(request.content)))
        return httpx.Response(201, json=[item(1), item(2, location="Indonesia"),
                                         item(3, title="Admin WFH", location="Bandung")])

    onsite, country_only, remote_title = jobs(SOURCE, handler)

    auth, body = seen[0]
    assert auth == "Bearer test-token"
    assert body == {
        "keywords": "software engineer", "location": "Indonesia", "datePosted": "past_24h",
        "experienceLevels": ["internship", "entry"], "maxResults": 5,
        "scrapeDetails": False, "expandSearch": False,
    }
    assert (onsite.track, onsite.work_mode, onsite.geo_eligibility) == (
        "id_private", "onsite", "onsite")
    assert onsite.apply_url == "https://id.linkedin.com/jobs/view/software-engineer-1"
    assert onsite.posted_at.date().isoformat() == "2026-12-19"
    # "Indonesia" alone is not evidence of a remote job.
    assert (country_only.work_mode, country_only.geo_eligibility) == ("onsite", "onsite")
    assert remote_title.work_mode == "remote"


def test_never_asks_for_more_than_the_daily_budget(monkeypatch):
    monkeypatch.setattr(linkedin, "TERMS", [f"term {n}" for n in range(30)])
    monkeypatch.setattr(linkedin, "PER_SEARCH", 5)
    monkeypatch.setattr(linkedin, "MAX_TOTAL", 12)
    asked = []

    def handler(request):
        asked.append(json.loads(request.content)["maxResults"])
        return httpx.Response(201, json=[])

    jobs(SOURCE, handler)
    assert asked == [5, 5, 2]


def test_skips_repeats_between_searches(monkeypatch):
    monkeypatch.setattr(linkedin, "TERMS", ["a", "b"])
    assert len(jobs(SOURCE, lambda r: httpx.Response(201, json=[item(1), item(2)]))) == 2


def test_no_token_fails_loudly(monkeypatch):
    monkeypatch.delenv("APIFY_TOKEN")
    with pytest.raises(RuntimeError, match="APIFY_TOKEN"):
        jobs(SOURCE, lambda r: httpx.Response(201, json=[]))


def test_a_refused_call_fails_the_run(monkeypatch):
    monkeypatch.setattr(linkedin, "TERMS", ["a"])
    with pytest.raises(httpx.HTTPStatusError):
        jobs(SOURCE, lambda r: httpx.Response(402, json={"error": "credit used up"}))


def test_one_failed_search_does_not_cost_the_others(monkeypatch):
    monkeypatch.setattr(linkedin, "TERMS", ["a", "b", "c"])
    calls = []

    def handler(request):
        term = json.loads(request.content)["keywords"]
        calls.append(term)
        if term == "b":
            return httpx.Response(500)
        return httpx.Response(201, json=[item(term), {"title": "no id"}])

    got = []
    with pytest.raises(httpx.HTTPStatusError):
        for parse in SOURCE.fetch(feeds_client(handler)):
            got.append(parse())
    assert calls == ["a", "b", "c"]
    assert [job.source_job_id for job in got] == ["a", "c"]


def test_a_blank_posted_date_is_not_an_error():
    (job,) = jobs(SOURCE, lambda r: httpx.Response(201, json=[item(1, postedDate="")]))
    assert job.posted_at is None
