from datetime import date, datetime, timedelta
from types import SimpleNamespace

from jobhub_ingest.digest import (
    WIB,
    _application_lines,
    _document_lines,
    _source_lines,
    build,
)

TODAY = date(2030, 5, 10)


class Rows:
    def __init__(self, rows):
        self.rows = rows

    def execute(self, statement):
        return self.rows


def application(**fields):
    base = dict.fromkeys(["deadline_at", "job_deadline", "next_action_date", "next_action_note",
                          "applied_at"])
    base |= {"title": "Dev", "company": "Acme", "source": "jobicy", "apply_url": "https://x.test/1"}
    return SimpleNamespace(**(base | fields))


def day(offset):
    return TODAY + timedelta(offset)


def test_deadlines_stop_after_three_days_and_passed_ones_are_dropped():
    rows = [application(deadline_at=day(n)) for n in (-1, 0, 3, 4)]
    lines = _application_lines(Rows(rows), TODAY)
    assert [line.split()[1] for line in lines] == [str(day(0)), str(day(3))]


def test_a_missed_next_action_stays_as_overdue():
    [line] = _application_lines(Rows([application(next_action_date=day(-2))]), TODAY)
    assert "(overdue)" in line and "Jobicy: <https://x.test/1>" in line


def test_a_job_deadline_is_read_in_wib():
    late = datetime(2030, 5, 10, 23, tzinfo=WIB)
    [line] = _application_lines(Rows([application(job_deadline=late)]), TODAY)
    assert str(TODAY) in line


def test_expired_documents_are_marked():
    rows = [("SKCK", day(-1)), ("TOEFL", day(5))]
    assert _document_lines(Rows(rows), TODAY) == [
        f"• SKCK: expired {day(-1)}", f"• TOEFL: expires {day(5)}"]


class Empty:
    def execute(self, statement):
        class Result(list):
            def scalar_one(self):
                return []

        return Result()


def test_an_empty_digest_says_all_clear():
    lines = build(Empty(), datetime(2030, 5, 10, 7, tzinfo=WIB))
    assert lines[-1].startswith("All clear") and str(TODAY) in lines[0]


def test_a_deadline_stops_mattering_once_applied_but_a_next_action_does_not():
    row = application(deadline_at=day(1), next_action_date=day(1), applied_at=day(-1))
    [line] = _application_lines(Rows([row]), TODAY)
    assert "next action" in line and "deadline" not in line


class Results:
    """Answers each statement with the next prepared result."""

    def __init__(self, *results):
        self.results = iter(results)

    def execute(self, statement):
        class Result(list):
            def scalar_one(self):
                return self[0]

        return Result(next(self.results))


def ran(source, status="success", found=5, error=None):
    return SimpleNamespace(source=source, status=status, jobs_found=found, error_message=error)


def test_every_kind_of_source_trouble_is_listed_until_it_is_over():
    latest = [
        ran("glints", found=0), ran("jobicy", found=0), ran("dealls", "failed", 0, "HTTP 500"),
        ran("watch-sscasn", "failed", 0, "timeout"), ran("watch-fhci"), ran("kalibrr"),
    ]
    enabled = ["glints", "jobicy", "dealls", "kalibrr", "remotive"]
    # Jobicy never found anything lately, so an empty run is normal there.
    lines = _source_lines(Results([enabled], latest, [("glints", 30)]), datetime.now(WIB))
    assert lines == [
        "• Glints returned no listings (it found 30 within the last 14 days)",
        "• Dealls failed: HTTP 500",
        "• Remotive: no run in the last 24 hours",
        "• watch-sscasn failed: timeout",
    ]
