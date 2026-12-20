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
