from datetime import date, datetime, timedelta
from types import SimpleNamespace

from jobhub_ingest.digest import WIB, _application_lines, _document_lines, build

TODAY = date(2030, 5, 10)


class Rows:
    def __init__(self, rows):
        self.rows = rows

    def execute(self, statement):
        return self.rows


def application(**fields):
    base = dict.fromkeys(["deadline_at", "job_deadline", "next_action_date", "next_action_note"])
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
