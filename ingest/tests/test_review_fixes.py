import httpx
import pytest
from factories import raw_job
from test_store import FakeEngine

from jobhub_ingest.filters import Preferences, matches
from jobhub_ingest.normalize import geo_eligibility, normalize, seniority
from jobhub_ingest.runner import Source, run_all
from jobhub_ingest.store import DbStore

PREFS = Preferences(remote_regions=["global"], enabled_sources=["first", "second"])


class Store:
    def __init__(self, fail_record=False):
        self.jobs, self.runs, self.fail_record = [], [], fail_record

    def add_new_jobs(self, jobs):
        self.jobs += jobs
        return jobs

    def fill_requirements(self, jobs):
        pass

    def record_run(self, run):
        if self.fail_record:
            raise RuntimeError("db gone")
        self.runs.append(run)


def fails_on_page_two(client):
    yield raw_job
    raise httpx.ConnectError("429")


def test_jobs_parsed_before_a_failure_are_kept():
    store = Store()
    added = run_all([Source("first", fails_on_page_two)], httpx.Client(), store, PREFS, {})
    assert len(added) == 1
    assert (store.runs[0].status, store.runs[0].new_jobs_added) == ("partial", 1)


def test_a_failed_run_log_does_not_stop_other_sources():
    sources = [Source("first", lambda c: [raw_job]), Source("second", lambda c: [raw_job])]
    added = run_all(sources, httpx.Client(), Store(fail_record=True), PREFS, {})
    assert len(added) == 2


@pytest.mark.parametrize(
    ("region", "expected"),
    [
        ("Anywhere in the US", None),
        ("Anywhere in Europe", None),
        ("Global (US only)", None),
        ("Remote - Worldwide", "global"),
        ("Europe, Worldwide", "global"),
    ],
)
def test_qualified_anywhere_is_not_global(region, expected):
    assert geo_eligibility([region]) == expected


def test_staff_usually_means_employee():
    assert seniority("IT Support Staff", None) is None
    assert seniority("Staff Software Engineer", None) == "senior"


def test_snippet_decodes_entities():
    job = normalize(raw_job(description="<p>R&amp;D team&nbsp;lead</p>"), {})
    assert job.description_snippet == "R&D team lead"


def test_no_region_preference_means_any_eligible_region():
    assert matches(normalize(raw_job(), {}), Preferences())
    assert not matches(normalize(raw_job(regions=["US"]), {}), Preferences())


@pytest.mark.parametrize("suffix", [" - Remote", ", Remote", " | Remote"])
def test_trailing_remote_does_not_change_the_hash(suffix):
    plain = normalize(raw_job(), {})
    tagged = normalize(raw_job(title="Junior Backend Developer" + suffix), {})
    assert plain.dedupe_hash == tagged.dedupe_hash


def test_new_jobs_keep_feed_order():
    jobs = [normalize(raw_job(company=name), {}) for name in ("A", "B", "C")]
    engine = FakeEngine(inserted=[(j.dedupe_hash, j.source, j.source_job_id) for j in jobs])
    assert DbStore(engine).add_new_jobs(jobs) == jobs
