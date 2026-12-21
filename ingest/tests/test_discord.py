import json
import logging

import httpx
import pytest
from factories import raw_job
from feeds import client

from jobhub_ingest import alert, alert_by_track, discord
from jobhub_ingest.normalize import normalize

URL = "https://discord.test/api/webhooks/1/not-a-real-token"


def job(**fields):
    return normalize(raw_job(**fields), {"USD": 16000.0})


def test_an_embed_links_the_job_and_names_the_source():
    [message] = discord.job_messages(
        [job(source="remoteok", salary_min=1000, salary_currency="USD", salary_period="month")]
    )
    [embed] = message["embeds"]
    assert embed["url"] == "https://example.com/1"
    assert embed["fields"][0]["value"] == "[Remote OK](https://example.com/1)"
    assert "Acme · Global · Rp 16.000.000 / month" == embed["description"]


def test_messages_stay_within_discord_limits():
    long = job(title="t" * 999, company="c" * 999, salary_raw="s" * 999,
               apply_url="https://example.com/" + "u" * 180)
    messages = discord.job_messages([long] * 53)
    assert [len(m.get("embeds", [])) for m in messages] == [10] * 5 + [0]
    assert messages[-1]["content"] == "+3 more in the feed"
    for message in messages[:-1]:
        total = sum(
            len(e["title"]) + len(e["description"])
            + sum(len(f["name"]) + len(f["value"]) for f in e["fields"])
            for e in message["embeds"]
        )
        assert total <= 6000


def test_text_is_split_between_lines():
    messages = discord.text_messages(["a" * 1500, "b" * 400, "c" * 400])
    assert [len(m["content"]) for m in messages] == [1901, 400]


def test_post_disables_mentions_and_retries_a_rate_limit(monkeypatch):
    waits, bodies = [], []
    monkeypatch.setattr(discord.time, "sleep", waits.append)

    def handler(request):
        bodies.append(json.loads(request.content))
        if len(bodies) == 1:
            return httpx.Response(429, json={"retry_after": 2.5})
        return httpx.Response(204)

    discord.post(client(handler), URL, {"content": "@everyone"})
    assert waits == [2.5]
    assert bodies[1]["allowed_mentions"] == {"parse": []}


def refused(request):
    return httpx.Response(404)


def unreachable(request):
    raise httpx.ConnectError(f"cannot reach {request.url}")


@pytest.mark.parametrize("handler", [refused, unreachable])
def test_a_failed_alert_is_reported_without_the_webhook_url(handler, caplog):
    caplog.set_level(logging.DEBUG, logger="jobhub_ingest")
    assert alert(client(handler), URL, [job()]) is False
    assert "Discord post failed" in caplog.text
    assert "not-a-real-token" not in caplog.text


def test_no_webhook_or_no_jobs_sends_nothing():
    def never(request):
        raise AssertionError("nothing should be sent")

    assert alert(client(never), None, [job()]) is True
    assert alert(client(never), URL, []) is True


def test_one_refused_message_does_not_drop_the_rest():
    posts = []

    def handler(request):
        posts.append(request)
        return httpx.Response(400 if len(posts) == 1 else 204)

    assert alert(client(handler), URL, [job()] * 25) is False
    assert len(posts) == 3


def test_an_overlong_link_is_left_out_of_the_embed():
    [message] = discord.job_messages([job(apply_url="https://example.com/" + "u" * 2100)])
    assert "url" not in message["embeds"][0]


def test_a_local_job_shows_its_work_mode_and_place():
    [message] = discord.job_messages(
        [job(source="glints", track="id_private", work_mode="hybrid",
             location="Bandung, Jawa Barat")]
    )
    [embed] = message["embeds"]
    assert embed["description"].startswith("Acme · Hybrid, Bandung, Jawa Barat · ")
    assert embed["fields"][0]["value"] == "[Glints](https://example.com/1)"


def test_each_track_goes_to_its_own_channel():
    posted = {}

    def handler(request):
        posted.setdefault(str(request.url), []).append(json.loads(request.content))
        return httpx.Response(204)

    jobs = [job(), job(source="glints", track="id_private", work_mode="onsite", location="Jakarta")]
    env = {
        "DISCORD_WEBHOOK_REMOTE_IT": "https://discord.test/remote",
        "DISCORD_WEBHOOK_ID_PRIVATE": "https://discord.test/local",
    }
    assert alert_by_track(client(handler), env, jobs) is True
    remote, local = (posted[f"https://discord.test/{name}"] for name in ("remote", "local"))
    assert len(remote[0]["embeds"]) == len(local[0]["embeds"]) == 1
    assert "Remote OK" not in str(local) and "Glints" in str(local)
    assert "Glints" not in str(remote)


def test_a_missing_channel_is_skipped_and_does_not_fail_the_run(caplog):
    def never(request):
        raise AssertionError("nothing should be sent")

    jobs = [job(source="glints", track="id_private", work_mode="onsite", location="Jakarta")]
    assert alert_by_track(client(never), {}, jobs) is True
    assert "DISCORD_WEBHOOK_ID_PRIVATE is not set" in caplog.text


def test_jobs_from_blocked_companies_get_no_alert():
    posted = []

    def handler(request):
        posted.append(json.loads(request.content))
        return httpx.Response(204)

    jobs = [job(company="PT Alpha Sekuritas Indonesia"), job(company="Beta Tech")]
    env = {"DISCORD_WEBHOOK_REMOTE_IT": "https://discord.test/remote"}
    assert alert_by_track(client(handler), env, jobs, ["sekuritas"]) is True
    [message] = posted
    assert len(message["embeds"]) == 1
    assert "Beta Tech" in str(message) and "Sekuritas" not in str(message)


def test_a_blocked_company_needs_every_word_of_an_entry_and_whole_words(caplog):
    from jobhub_ingest.filters import is_blocked_company

    assert is_blocked_company("PT Trimegah Sekuritas Indonesia Tbk", ["sekuritas"])
    assert is_blocked_company("Global Asia Trading", ["asia trading"])
    assert not is_blocked_company("Asia Pacific", ["asia trading"])
    assert not is_blocked_company("PT Security Systems", ["sekuritas"])
    assert not is_blocked_company("PT Sekuritas", [])
