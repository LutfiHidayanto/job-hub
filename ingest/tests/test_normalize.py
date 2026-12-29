import pytest
from factories import raw_job

from jobhub_ingest.normalize import geo_eligibility, normalize, place_key, seniority


@pytest.mark.parametrize(
    ("regions", "expected"),
    [
        ([], "global"),
        ([""], "global"),
        (["Anywhere in the World"], "global"),
        (["Worldwide"], "global"),
        (["Indonesia", "Japan"], "id"),
        (["APAC, Europe"], "apac"),
        (["Southeast Asia"], "apac"),
        (["USA Only"], None),
        (["Eurasia Customs Union"], None),
        (["Western Asia (Middle East)"], None),
        (["Western Asia (Middle East)", "APAC"], "apac"),
    ],
)
def test_geo_eligibility(regions, expected):
    assert geo_eligibility(regions) == expected


@pytest.mark.parametrize(
    ("title", "stated", "expected"),
    [
        ("Senior Developer", None, "senior"),
        ("Engineering Manager", None, "senior"),
        ("Developer", "Senior", "senior"),
        ("Software Engineer Intern", None, "intern"),
        ("Jr. Developer", None, "junior"),
        ("Internal Tools Developer", None, None),
        ("Developer", "Any", None),
        ("Staff Security Software Engineer", None, "senior"),
        ("Staff Software Development Engineer", None, "senior"),
        ("Staff Front-End Engineer", None, "senior"),
        ("Staff IT Support", None, None),
        ("IT Support (Head Office)", None, None),
        ("Head of Engineering", None, "senior"),
        ("Product Manager Intern", "Intern", "intern"),
        ("Project Manager (Internship)", None, "intern"),
        ("Magang Product Manager", None, "intern"),
        ("Internship Program Manager", None, "senior"),
        ("Program Manager, Internship", None, "senior"),
        ("Manager, Intern Programs", None, "senior"),
    ],
)
def test_seniority(title, stated, expected):
    assert seniority(title, stated) == expected


def test_same_job_on_two_boards_has_one_hash():
    first = raw_job(source="a", company="Acme, Inc.", title="Full-Stack Developer (Remote)",
                    regions=["Worldwide"])
    second = raw_job(source="b", company="ACME", title="Fullstack Developer",
                     regions=["Anywhere in the World"])
    assert normalize(first, {}).dedupe_hash == normalize(second, {}).dedupe_hash


def test_different_titles_and_companies_differ():
    hashes = {
        normalize(raw_job(**fields), {}).dedupe_hash
        for fields in ({}, {"company": "Other"}, {"title": "Junior Frontend Developer"})
    }
    assert len(hashes) == 3


def test_normalize_fills_salary_timezone_and_snippet():
    job = normalize(
        raw_job(salary_min=12000, salary_currency="USD", salary_period="year",
                utc_offsets=[-5, 8], description="<p>Hello   <b>there</b></p>"),
        {"USD": 18000.0},
    )
    assert job.salary_monthly_idr == 18_000_000
    assert job.timezone_overlap is True
    assert job.description_snippet == "Hello there"
    assert job.apply_url == "https://example.com/1"


def test_remote_defaults_are_unchanged():
    job = normalize(raw_job(regions=["Worldwide"]), {})
    assert (job.track, job.work_mode, job.geo_eligibility) == ("remote", "remote", "global")


def test_onsite_local_job():
    job = normalize(
        raw_job(track="id_private", work_mode="onsite", location="Jakarta Selatan"), {}
    )
    assert (job.track, job.work_mode, job.geo_eligibility) == ("id_private", "onsite", "onsite")
    assert job.location == "Jakarta Selatan"


def test_remote_job_on_a_local_board_is_open_to_indonesia():
    job = normalize(raw_job(track="id_private", work_mode="remote", location="Indonesia"), {})
    assert (job.work_mode, job.geo_eligibility) == ("remote", "id")


def test_onsite_hash_ignores_how_the_city_is_written():
    def hash_of(location):
        raw = raw_job(track="id_private", work_mode="onsite", location=location)
        return normalize(raw, {}).dedupe_hash

    assert hash_of("Jakarta Selatan") == hash_of("DKI Jakarta")
    assert hash_of("Jakarta") != hash_of("Surabaya")


def test_onsite_and_remote_listing_do_not_share_a_hash():
    remote = normalize(raw_job(regions=["Worldwide"]), {})
    local = normalize(raw_job(track="id_private", work_mode="onsite", location="Jakarta"), {})
    assert remote.dedupe_hash != local.dedupe_hash


def test_onsite_hash_tells_cities_in_one_province_apart():
    def hash_of(location):
        raw = raw_job(track="id_private", work_mode="onsite", location=location)
        return normalize(raw, {}).dedupe_hash

    assert hash_of("Bandung, Jawa Barat") != hash_of("Depok, Jawa Barat")
    assert hash_of("Bandung, Jawa Barat") == hash_of("Kota Bandung")


# The same table is in web/src/lib/place.test.ts: both sides must hash a place alike.
@pytest.mark.parametrize(
    ("location", "expected"),
    [
        ("Jakarta", "jakarta"),
        ("Jakarta Selatan, DKI Jakarta", "jakarta"),
        ("South Jakarta, Jakarta, Indonesia", "jakarta"),
        ("Bandung, Jawa Barat", "bandung"),
        ("Bandung, West Java, Indonesia", "bandung"),
        ("Kota Bandung", "bandung"),
        ("Sleman, Yogyakarta", "yogyakarta"),
        ("Surabaya, East Java", "surabaya"),
        ("Karawang, Jawa Barat", "karawang"),
        ("Kabupaten Karawang, West Java", "karawang"),
        ("Cirebon, Jawa Barat", "cirebon"),
        ("Kediri, East Java, Indonesia", "kediri"),
        ("Jawa Barat", "west java"),
        ("West Java, Indonesia", "west java"),
        ("Medan, Sumatera Utara", "medan sumatera utara"),
        ("Kemayoran (Jakarta Pusat)", "jakarta"),
        ("", ""),
    ],
)
def test_place_key(location, expected):
    assert place_key(location) == expected
