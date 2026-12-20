from jobhub_ingest.models import RawJob


def raw_job(**fields) -> RawJob:
    base = {
        "source": "test",
        "title": "Junior Backend Developer",
        "company": "Acme",
        "apply_url": "https://example.com/1",
    }
    return RawJob(**(base | fields))
