"""Discord webhook messages. A webhook URL is a secret: it never reaches a log or an error."""

import time

import httpx

from .models import Job

SOURCE_NAMES = {
    "himalayas": "Himalayas",
    "jobicy": "Jobicy",
    "remotive": "Remotive",
    "remoteok": "Remote OK",
    "weworkremotely": "We Work Remotely",
    "glints": "Glints",
    "kalibrr": "Kalibrr",
    "dealls": "Dealls",
    "kitalulus": "KitaLulus",
    "linkedin": "LinkedIn",
}
_REGIONS = {"global": "Global", "apac": "APAC", "id": "Indonesia"}
MAX_JOBS = 50
PER_MESSAGE = 10
MAX_CONTENT = 2000
MAX_WAIT = 60


class DiscordError(Exception):
    pass


def _cut(text: str, length: int) -> str:
    return text if len(text) <= length else text[: length - 1] + "…"


def post(client: httpx.Client, url: str, payload: dict) -> None:
    # Scraped text must never ping anyone.
    payload = payload | {"allowed_mentions": {"parse": []}}
    try:
        response = client.post(url, json=payload)
        if response.status_code == 429:
            time.sleep(min(float(response.json().get("retry_after", 1)), MAX_WAIT))
            response = client.post(url, json=payload)
    except (httpx.HTTPError, httpx.InvalidURL, ValueError) as error:
        # The original message can contain the URL, so it is dropped.
        raise DiscordError(f"Discord post failed: {type(error).__name__}") from None
    if not response.is_success:
        raise DiscordError(f"Discord post failed: HTTP {response.status_code}")


def _embed(job: Job) -> dict:
    """At most about 500 characters, so ten stay under Discord's 6000 per message."""
    source = SOURCE_NAMES.get(job.source, job.source)
    # A very long link would break the field limit, so then only the title links.
    link = f"[{source}]({job.apply_url})" if len(job.apply_url) <= 200 else source
    if job.salary_monthly_idr:
        salary = f"Rp {job.salary_monthly_idr:,} / month".replace(",", ".")
    else:
        salary = _cut(job.salary_raw or "Not stated", 80)
    if job.geo_eligibility == "onsite":
        region = _cut(f"{job.work_mode.capitalize()}, {job.location or 'location not stated'}", 80)
    else:
        region = _REGIONS.get(job.geo_eligibility or "", "Unknown")
    embed = {
        "title": _cut(job.title, 150),
        "description": _cut(f"{_cut(job.company, 80)} · {region} · {salary}", 200),
        "fields": [{"name": "Source", "value": link}],
    }
    # Discord refuses the whole message over a longer one.
    if len(job.apply_url) <= 2048:
        embed["url"] = job.apply_url
    return embed


def job_messages(jobs: list[Job]) -> list[dict]:
    shown = jobs[:MAX_JOBS]
    messages = [
        {"embeds": [_embed(job) for job in shown[i : i + PER_MESSAGE]]}
        for i in range(0, len(shown), PER_MESSAGE)
    ]
    if len(jobs) > len(shown):
        messages.append({"content": f"+{len(jobs) - len(shown)} more in the feed"})
    return messages


def text_messages(lines: list[str]) -> list[dict]:
    """Packs whole lines into as few messages as fit."""
    messages, content = [], ""
    for line in lines:
        line = _cut(line, MAX_CONTENT)
        if content and len(content) + 1 + len(line) > MAX_CONTENT:
            messages.append({"content": content})
            content = line
        else:
            content = f"{content}\n{line}" if content else line
    return messages + ([{"content": content}] if content else [])
