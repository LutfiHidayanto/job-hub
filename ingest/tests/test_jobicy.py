import httpx
from feeds import jobs

from jobhub_ingest.sources.jobicy import SOURCE


def item(number, **fields):
    base = {
        "id": number,
        "url": f"https://jobicy.com/jobs/{number}-dev",
        "jobTitle": "Developer &amp; Tester",
        "companyName": "Acme",
        "jobGeo": "Japan,  APAC",
        "jobLevel": "Midweight",
        "salaryMin": 12000,
        "salaryMax": 12000,
        "salaryCurrency": "USD",
        "salaryPeriod": "yearly",
        "pubDate": "2026-12-20T11:19:01+00:00",
    }
    return base | fields


def test_follows_the_cursor_and_keeps_the_filters():
    def feed(request):
        assert request.url.params["geo"] == "apac,anywhere"
        if "cursor" not in request.url.params:
            return httpx.Response(200, json={"jobs": [item(1)], "nextCursor": "next"})
        return httpx.Response(
            200, json={"jobs": [item(2, jobLevel="Entry-Level, Junior")], "nextCursor": None}
        )

    first, second = jobs(SOURCE, feed)
    assert (first.source_job_id, first.title) == ("1", "Developer & Tester")
    assert (first.geo_eligibility, first.seniority) == ("apac", "mid")
    assert first.salary_monthly_idr == 16_000_000
    assert (second.source_job_id, second.seniority) == ("2", "junior")
