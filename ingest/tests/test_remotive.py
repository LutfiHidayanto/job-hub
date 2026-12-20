import httpx
from feeds import jobs

from jobhub_ingest.sources.remotive import SOURCE


def test_parses_a_job():
    item = {
        "id": 7,
        "url": "https://remotive.com/remote-jobs/software-development/dev-7",
        "title": "Developer",
        "company_name": "Acme",
        "candidate_required_location": "Europe, APAC",
        "salary": "$14/hour",
        "publication_date": "2026-12-18T17:17:18",
    }
    [job] = jobs(SOURCE, lambda request: httpx.Response(200, json={"jobs": [item]}))
    assert (job.source_job_id, job.geo_eligibility) == ("7", "apac")
    assert (job.salary_raw, job.salary_monthly_idr) == ("$14/hour", None)
    assert job.posted_at.utcoffset().total_seconds() == 0
