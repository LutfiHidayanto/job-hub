from datetime import UTC, datetime

import pytest

from jobhub_ingest.normalize import normalize
from jobhub_ingest.sources.kitalulus import (
    parse,
    parse_cards,
    parse_posted,
    parse_salary,
)

NOW = datetime(2026, 12, 21, 3, 0, tzinfo=UTC)


def card(slug, title, company, place, salary, posted):
    return (
        f'<a href="/lowongan/detail/{slug}"><div><span><img alt="{company}"></span>'
        f'<h3 title="{title}">{title}</h3><p>{company}</p></div>'
        f"<div><svg></svg><p>{place}</p><p>Minimal S1</p><p>{salary}</p><p>{posted}</p></div></a>"
    )


PAGE = (
    "<html><body>"
    + card("full-stack-developer-5eyq", "Full Stack Developer", "PT Bosowa Berlian Motor",
           "Kota Surabaya, Jawa Timur", "Rp\xa05.000.000 - Rp\xa07.000.000", "3 hari lalu")
    + card("admin-wfh-xxja", "Admin Freelance WFH", "Misi Seru", "Jakarta Selatan, DKI Jakarta",
           "Dapat Dinegosiasikan", "Hari ini")
    + '<a href="/lowongan/detail/banner"><div>Promoted banner</div></a>'
    + "</body></html>"
)


def test_reads_the_job_cards_and_skips_banners():
    cards = parse_cards(PAGE)
    assert [c["title"] for c in cards] == ["Full Stack Developer", "Admin Freelance WFH"]
    assert cards[0] == {
        "href": "/lowongan/detail/full-stack-developer-5eyq",
        "title": "Full Stack Developer",
        "company": "PT Bosowa Berlian Motor",
        "location": "Kota Surabaya, Jawa Timur",
        "salary": "Rp\xa05.000.000 - Rp\xa07.000.000",
        "posted": "3 hari lalu",
    }


def test_a_card_without_the_education_line_is_still_read_right():
    page = (
        '<a href="/lowongan/detail/x-1"><h3>QA Engineer</h3><p>Acme</p>'
        "<p>Kota Bandung, Jawa Barat</p><p>Rp 6.000.000</p><p>kemarin</p></a>"
    )
    [card] = parse_cards(page)
    assert (card["salary"], card["posted"]) == ("Rp 6.000.000", "kemarin")
    assert parse_posted("kemarin", NOW).date().isoformat() == "2026-12-20"


def test_builds_local_jobs():
    paid, remote = (normalize(parse(c, NOW), {"IDR": 1.0}) for c in parse_cards(PAGE))
    assert (paid.track, paid.work_mode, paid.geo_eligibility) == ("id_private", "onsite", "onsite")
    assert paid.salary_monthly_idr == 6_000_000
    assert paid.apply_url == "https://www.kitalulus.com/lowongan/detail/full-stack-developer-5eyq"
    assert paid.source_job_id == "full-stack-developer-5eyq"
    assert paid.posted_at.date().isoformat() == "2026-12-18"
    assert (remote.work_mode, remote.geo_eligibility) == ("remote", "id")
    assert remote.salary_monthly_idr is None and remote.salary_raw == "Dapat Dinegosiasikan"


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("Hari ini", "2026-12-21"),
        ("2 jam lalu", "2026-12-21"),
        ("6 hari lalu", "2026-12-15"),
        ("2 minggu lalu", "2026-12-07"),
        ("12 Des 2026", "2026-12-12"),
        ("1 Mei 2026", "2026-05-01"),
        ("Baru saja", "2026-12-21"),
        ("5 detik lalu", "2026-12-21"),
        ("1 hari yang lalu", "2026-12-20"),
        # Without a date these would pass the 30-day filter as new.
        ("30+ hari lalu", "2026-11-21"),
        ("1 tahun lalu", "2025-12-21"),
        ("kemarin?", None),
        ("3 Xyz 2026", None),
    ],
)
def test_parse_posted(text, expected):
    got = parse_posted(text, NOW)
    assert (got.date().isoformat() if got else None) == expected


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("Rp\xa05.000.000 - Rp\xa07.000.000", (5_000_000, 7_000_000)),
        ("Rp 4.500.000", (4_500_000, 4_500_000)),
        ("Rp. 5.000.000 - Rp. 7.000.000", (5_000_000, 7_000_000)),
        ("Dapat Dinegosiasikan", (None, None)),
    ],
)
def test_parse_salary(text, expected):
    assert parse_salary(text) == expected
