import json
from pathlib import Path

import httpx
import pytest
from feeds import client, jobs

from jobhub_ingest.sources import kalibrr
from jobhub_ingest.sources.kalibrr import SOURCE

FIXTURE = json.loads((Path(__file__).parent / "fixtures" / "kalibrr.json").read_text("utf8"))


def page(data=FIXTURE) -> httpx.Response:
    html = f'<html><script id="__NEXT_DATA__" type="application/json">{json.dumps(data)}</script>'
    return httpx.Response(200, text=html)


@pytest.fixture(autouse=True)
def one_search(monkeypatch):
    monkeypatch.setattr(kalibrr, "DELAY", 0)
    monkeypatch.setattr(kalibrr, "KEYWORDS", ["web developer"])


def test_parses_the_listings():
    hidden_pay, remote, hybrid, far_deadline, near_deadline = jobs(SOURCE, lambda r: page())

    assert (hidden_pay.track, hidden_pay.work_mode, hidden_pay.geo_eligibility) == (
        "id_private", "onsite", "onsite")
    assert hidden_pay.location == "South Jakarta City, Jakarta"
    assert hidden_pay.apply_url.startswith("https://www.kalibrr.com/c/prima-vista-solusi/jobs/140474/")
    assert hidden_pay.salary_monthly_idr is None  # the board hides this salary
    assert (remote.work_mode, remote.geo_eligibility) == ("remote", "id")
    assert hybrid.work_mode == "hybrid"
    assert far_deadline.deadline_at is None  # a placeholder a year ahead
    assert near_deadline.deadline_at.date().isoformat() == "2026-12-24"
    assert near_deadline.posted_at.date().isoformat() == "2026-10-12"


def test_shows_a_salary_the_board_shows():
    item = FIXTURE["props"]["pageProps"]["jobs"][0] | {"salaryShown": True}
    data = {"props": {"pageProps": {"jobs": [item]}}}
    (job,) = jobs(SOURCE, lambda r: page(data))
    assert job.salary_monthly_idr == 6_500_000


def test_reads_the_indonesian_site(monkeypatch):
    hosts = []

    def feed(request):
        hosts.append(request.url.host)
        return page()

    jobs(SOURCE, feed)
    assert hosts == ["www.kalibrr.id"]


def test_asks_for_the_newest_and_skips_repeats(monkeypatch):
    monkeypatch.setattr(kalibrr, "KEYWORDS", ["backend developer", "junior developer"])
    asked = []

    def feed(request):
        asked.append((request.url.path, request.url.params["sort"]))
        return page()

    assert len(jobs(SOURCE, feed)) == 5
    assert asked == [
        ("/id-ID/home/te/backend-developer", "Freshness"),
        ("/id-ID/home/te/junior-developer", "Freshness"),
    ]


def test_skips_jobs_in_other_countries():
    first, second = FIXTURE["props"]["pageProps"]["jobs"][:2]
    def at(city, country):
        return {"googleLocation": {"addressComponents": {"city": city, "country": country}}}

    abroad = second | at("Manila", "Philippines")
    local = first | at("Bandung", "Indonesia")
    data = {"props": {"pageProps": {"jobs": [abroad, local]}}}
    (job,) = jobs(SOURCE, lambda r: page(data))
    assert job.location == "Bandung"


def test_a_malformed_date_costs_only_the_deadline():
    item = FIXTURE["props"]["pageProps"]["jobs"][4] | {"applicationEndDate": "2026-12-24T00:00:00"}
    item["activationDate"] = "2026-12-01T00:00:00+00:00"
    data = {"props": {"pageProps": {"jobs": [item]}}}
    (job,) = jobs(SOURCE, lambda r: page(data))
    assert job.deadline_at is None


def test_one_failed_search_does_not_cost_the_others(monkeypatch):
    monkeypatch.setattr(kalibrr, "KEYWORDS", ["first", "second"])

    def feed(request):
        if request.url.path.endswith("/first"):
            return httpx.Response(503)
        return page()

    got = []
    with pytest.raises(httpx.HTTPStatusError):
        for parse in SOURCE.fetch(client(feed)):
            got.append(parse())
    assert len(got) == 5
