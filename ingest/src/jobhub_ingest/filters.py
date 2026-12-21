from collections.abc import Sequence
from datetime import UTC, datetime, timedelta

from pydantic import BaseModel, field_validator

from .models import Job
from .normalize import canonical, place_matches

# Some feeds keep listings for years.
MAX_AGE = timedelta(days=30)


class Preferences(BaseModel):
    include_keywords: list[str] = []
    exclude_keywords: list[str] = []
    seniority_levels: list[str] = []
    locations: list[str] = []
    remote_regions: list[str] = []
    min_salary_idr: int | None = None
    enabled_sources: list[str] = []
    blocked_companies: list[str] = []

    @field_validator("locations", "blocked_companies", mode="after")
    @classmethod
    def _drop_blanks(cls, places: list[str]) -> list[str]:
        """A fresh database stores [""] for "none set", which must mean no filter."""
        return [place for place in places if place.strip()]


def _mentions(title: str, keyword: str) -> bool:
    """True when every word of the keyword is in the title, in any order."""
    words = canonical(keyword).split()
    return bool(words) and set(words) <= set(canonical(title).split())


def is_blocked_company(company: str, blocked: Sequence[str]) -> bool:
    """True when the name has every word of some entry. Keep in step with web/src/lib/blocked.ts."""
    return any(_mentions(company, entry) for entry in blocked)


def _is_old(posted_at: datetime | None) -> bool:
    if posted_at is None:
        return False
    if posted_at.tzinfo is None:
        posted_at = posted_at.replace(tzinfo=UTC)
    return datetime.now(UTC) - posted_at > MAX_AGE


def matches(job: Job, prefs: Preferences) -> bool:
    if _is_old(job.posted_at):
        return False
    if job.geo_eligibility is None:
        return False
    if job.geo_eligibility == "onsite":
        if not place_matches(job.location, prefs.locations):
            return False
    elif prefs.remote_regions and job.geo_eligibility not in prefs.remote_regions:
        return False
    # A worldwide job tied to far-off timezones isn't really open from WIB.
    if job.geo_eligibility == "global" and job.timezone_overlap is False:
        return False
    # Most listings state no level, so only a stated, unwanted level rejects.
    if job.seniority and prefs.seniority_levels and job.seniority not in prefs.seniority_levels:
        return False
    if prefs.include_keywords and not any(_mentions(job.title, k) for k in prefs.include_keywords):
        return False
    if any(_mentions(job.title, k) for k in prefs.exclude_keywords):
        return False
    return not (
        prefs.min_salary_idr
        and job.salary_monthly_idr is not None
        and job.salary_monthly_idr < prefs.min_salary_idr
    )
