import httpx
from factories import raw_job

from jobhub_ingest.filters import Preferences
from jobhub_ingest.runner import Source, run_all


class FakeStore:
    def __init__(self):
        self.jobs, self.runs, self.filled = [], [], []

    def add_new_jobs(self, jobs):
        self.jobs += jobs
        return jobs

    def fill_requirements(self, jobs):
        self.filled += jobs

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


def test_listings_seen_again_get_their_details_filled_but_are_not_new():
    class SeenBefore(FakeStore):
        def add_new_jobs(self, jobs):
            return []

    store = SeenBefore()
    prefs = Preferences(remote_regions=["global"], enabled_sources=["good"])
    added = run_all([Source("good", good)], httpx.Client(), store, prefs, {})
    # Nothing to announce on Discord, yet the stored row still learns the details.
    assert added == []
    assert len(store.filled) == 1


def test_a_failed_detail_update_does_not_fail_the_source():
    class BrokenFill(FakeStore):
        def fill_requirements(self, jobs):
            raise RuntimeError("database hiccup")

    store = BrokenFill()
    prefs = Preferences(remote_regions=["global"], enabled_sources=["good"])
    added = run_all([Source("good", good)], httpx.Client(), store, prefs, {})
    assert len(added) == 1
    assert store.runs[0].status == "success"
