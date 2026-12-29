import httpx
import pytest
from feeds import client, jobs

from jobhub_ingest.sources.himalayas import SOURCE


def item(**fields):
    base = {
        "guid": "https://himalayas.app/companies/acme/jobs/dev",
        "applicationLink": "https://himalayas.app/companies/acme/jobs/dev?utm_source=api",
        "title": "Backend Developer",
        "companyName": "Acme",
        "seniority": ["Mid-level", "Entry-level"],
        "locationRestrictions": ["Indonesia"],
        "timezoneRestrictions": [7],
        "minSalary": 12000,
        "maxSalary": 12000,
        "currency": "USD",
        "salaryPeriod": "annual",
        "pubDate": 1797653565,
        "expiryDate": 1802837565,
    }
    return base | fields


def feed(request):
    page = request.url.params["page"]
    return httpx.Response(200, json={"jobs": [item()] if page == "1" else []})


def test_parses_a_job_once_across_queries():
    [job] = jobs(SOURCE, feed)
    assert (job.source, job.company, job.geo_eligibility) == ("himalayas", "Acme", "id")
    assert job.salary_monthly_idr == 16_000_000
    assert job.posted_at.year == 2026 and job.deadline_at is None


def test_a_job_open_to_entry_level_is_not_counted_as_mid():
    [job] = jobs(SOURCE, feed)
    assert job.seniority == "fresh_graduate"


def test_a_429_keeps_the_pages_already_read():
    def limited(request):
        if request.url.params["page"] == "1":
            return feed(request)
        return httpx.Response(429)

    items = iter(SOURCE.fetch(client(limited)))
    assert next(items)().title == "Backend Developer"
    with pytest.raises(httpx.HTTPStatusError):
        next(items)


def test_a_failed_general_search_does_not_cancel_the_entry_level_one():
    def flaky(request):
        entry_level = "seniority" in request.url.params
        if not entry_level:
            return httpx.Response(503)
        jobs = [item()] if request.url.params["page"] == "1" else []
        return httpx.Response(200, json={"jobs": jobs})

    items = iter(SOURCE.fetch(client(flaky)))
    assert next(items)().title == "Backend Developer"
    with pytest.raises(httpx.HTTPStatusError):
        next(items)
