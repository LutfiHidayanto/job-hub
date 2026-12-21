from datetime import UTC, datetime, timedelta

import pytest
from factories import raw_job

from jobhub_ingest.filters import Preferences, matches
from jobhub_ingest.normalize import normalize

PREFS = Preferences(
    include_keywords=["Backend Developer", "ODP IT"],
    exclude_keywords=["php"],
    seniority_levels=["intern", "fresh_graduate", "junior"],
    remote_regions=["id", "apac", "global"],
    min_salary_idr=10_000_000,
)


@pytest.mark.parametrize(
    ("fields", "expected"),
    [
        ({}, True),
        ({"title": "Back-End Developer"}, True),  # no level stated
        ({"title": "ODP - IT"}, True),
        ({"title": "Senior Backend Developer"}, False),
        ({"title": "Junior Designer"}, False),
        ({"title": "Junior PHP Backend Developer"}, False),
        ({"regions": ["US"]}, False),
        ({"utc_offsets": [-8, -5]}, False),
        ({"utc_offsets": [7]}, True),
        ({"salary_min": 100, "salary_currency": "USD", "salary_period": "month"}, False),
        ({"salary_min": 900, "salary_currency": "USD", "salary_period": "month"}, True),
    ],
)
def test_matches(fields, expected):
    assert matches(normalize(raw_job(**fields), {"USD": 18000.0}), PREFS) is expected


@pytest.mark.parametrize(("days_ago", "expected"), [(29, True), (31, False)])
def test_old_listings_are_rejected(days_ago, expected):
    posted = datetime.now(UTC) - timedelta(days=days_ago)
    assert matches(normalize(raw_job(posted_at=posted), {}), PREFS) is expected


def test_a_posting_date_without_a_timezone_is_read_as_utc():
    posted = datetime.now(UTC).replace(tzinfo=None)
    assert matches(normalize(raw_job(posted_at=posted), {}), PREFS)


def _local(location, work_mode="onsite", **fields):
    raw = raw_job(track="id_private", work_mode=work_mode, location=location, **fields)
    return normalize(raw, {})


@pytest.mark.parametrize(
    ("location", "work_mode", "expected"),
    [
        ("Jakarta Selatan", "onsite", True),
        ("Bandung, Jawa Barat", "hybrid", True),
        ("Sleman, DIY", "onsite", True),
        ("Medan", "onsite", False),
        ("Balikpapan, Kalimantan Timur", "onsite", False),
        (None, "onsite", False),
        ("Medan", "remote", True),
    ],
)
def test_local_jobs_follow_preferred_locations(location, work_mode, expected):
    prefs = Preferences(
        locations=["Jakarta", "West Java", "Yogyakarta"], remote_regions=["id", "apac", "global"]
    )
    assert matches(_local(location, work_mode), prefs) is expected


def test_no_locations_means_no_location_filter():
    assert matches(_local("Medan"), Preferences())


def test_local_jobs_still_respect_keywords_and_level():
    prefs = Preferences(include_keywords=["Backend Developer"], seniority_levels=["junior"])
    assert not matches(_local("Jakarta", title="Marketing Manager"), prefs)
    assert not matches(_local("Jakarta", title="Senior Backend Developer"), prefs)
    assert matches(_local("Jakarta", title="Junior Backend Developer"), prefs)


def test_blank_locations_mean_no_filter():
    prefs = Preferences.model_validate({"locations": [""]})
    assert prefs.locations == []
    assert matches(_local("Medan"), prefs)


def test_the_board_searches_cover_data_science_and_ai():
    from jobhub_ingest.sources import dealls, nextdata

    for term in ("data scientist", "machine learning", "ai engineer"):
        assert term in nextdata.KEYWORDS
    assert {"data", "machine learning", "ai"} <= set(dealls.TERMS)


def test_blocked_companies_are_read_from_preferences_without_blank_entries():
    prefs = Preferences.model_validate({"blocked_companies": ["sekuritas", " ", ""]})
    assert prefs.blocked_companies == ["sekuritas"]
    assert Preferences().blocked_companies == []
