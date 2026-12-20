import httpx
from factories import raw_job

from jobhub_ingest.filters import Preferences
from jobhub_ingest.runner import Source, run_all


class FakeStore:
    def __init__(self):
        self.jobs, self.runs = [], []

    def add_new_jobs(self, jobs):
        self.jobs += jobs
        return jobs

    def record_run(self, run):
        self.runs.append(run)


def good(client):
    return [raw_job]


def broken(client):
    raise httpx.ConnectError("boom")


def one_bad_item(client):
    return [raw_job, lambda: raw_job(title="")]


def all_bad(client):
    return [lambda: raw_job(title="")]


def run(*sources, enabled=None):
    store = FakeStore()
    prefs = Preferences(remote_regions=["global"], enabled_sources=enabled or
                        [s.name for s in sources])
    added = run_all(list(sources), httpx.Client(), store, prefs, {})
    return added, {r.source: r for r in store.runs}


def test_a_failing_source_does_not_stop_the_others():
    added, runs = run(Source("broken", broken), Source("good", good))
    assert len(added) == 1
    assert runs["broken"].status == "failed"
    assert "boom" in runs["broken"].error_message
    assert (runs["good"].status, runs["good"].jobs_found, runs["good"].new_jobs_added) == (
        "success", 1, 1)


def test_bad_items_make_a_run_partial_or_failed():
    added, runs = run(Source("mixed", one_bad_item), Source("bad", all_bad))
    assert len(added) == 1
    assert (runs["mixed"].status, runs["mixed"].jobs_found) == ("partial", 2)
    assert runs["bad"].status == "failed"


def test_disabled_sources_are_skipped():
    added, runs = run(Source("good", good), enabled=["other"])
    assert added == [] and runs == {}
