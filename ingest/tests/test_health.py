from datetime import UTC, datetime

import httpx
from feeds import client

from jobhub_ingest import report_problems
from jobhub_ingest.health import problems
from jobhub_ingest.runner import Run

NOW = datetime(2026, 12, 21, tzinfo=UTC)


def run(source="glints", status="success", found=10, error=None):
    return Run(source, NOW, NOW, status, found, 0, error)


def previously(status, found):
    return lambda _run: (status, found)


def test_a_source_that_just_failed_is_reported_with_its_error():
    [line] = problems([run(status="failed", found=0, error="HTTPStatusError: 403")],
                      previously("success", 10))
    assert line == "• Glints failed: HTTPStatusError: 403"


def test_a_source_that_keeps_failing_stays_quiet():
    assert problems([run(status="failed", found=0)], previously("failed", 0)) == []


def test_a_first_ever_failure_is_reported():
    assert len(problems([run(status="failed", found=0)], lambda _run: None)) == 1


def test_a_source_that_suddenly_finds_nothing_is_reported():
    [line] = problems([run(found=0)], previously("success", 42))
    assert "Glints returned no listings" in line and "42" in line


def test_nothing_found_is_not_news_when_it_never_found_anything():
    assert problems([run(found=0)], previously("success", 0)) == []
    assert problems([run(found=0)], previously("failed", 0)) == []
    assert problems([run(found=0)], lambda _run: None) == []


def test_healthy_and_partial_runs_are_not_reported():
    assert problems([run(), run(status="partial", found=5)], previously("success", 10)) == []


class Store:
    runs = [run(status="failed", found=0, error="boom")]

    def previous_run(self, _run):
        return ("success", 3)


def test_problems_are_posted_to_the_health_channel():
    posts = []

    def handler(request):
        posts.append((str(request.url), request.content.decode()))
        return httpx.Response(204)

    report_problems(client(handler), "https://discord.test/health", Store())
    [(url, body)] = posts
    assert url == "https://discord.test/health" and "Glints failed: boom" in body


def test_a_dead_webhook_never_fails_the_run(caplog):
    report_problems(client(lambda request: httpx.Response(500)), "https://discord.test/x", Store())
    assert "could not report source problems" in caplog.text


def test_no_webhook_sends_nothing():
    def never(request):
        raise AssertionError("nothing should be sent")

    report_problems(client(never), None, Store())
