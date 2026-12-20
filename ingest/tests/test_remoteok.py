import httpx
from feeds import jobs

from jobhub_ingest.sources.remoteok import SOURCE


def test_skips_the_legal_notice():
    feed = [
        {"last_updated": 1, "legal": "API Terms of Service"},
        {
            "id": "9",
            "url": "https://remoteOK.com/remote-jobs/dev-9",
            "position": "Developer",
            "company": "Acme",
            "location": "Asia",
            "salary_min": 12000,
            "salary_max": 0,
            "date": "2026-12-19T15:40:07+00:00",
        },
    ]
    [job] = jobs(SOURCE, lambda request: httpx.Response(200, json=feed))
    assert (job.source_job_id, job.geo_eligibility, job.location) == ("9", "apac", "Asia")
    assert job.salary_monthly_idr == 16_000_000
