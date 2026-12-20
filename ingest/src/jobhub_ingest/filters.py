from pydantic import BaseModel

from .models import Job
from .normalize import canonical


class Preferences(BaseModel):
    include_keywords: list[str] = []
    exclude_keywords: list[str] = []
    seniority_levels: list[str] = []
    remote_regions: list[str] = []
    min_salary_idr: int | None = None
    enabled_sources: list[str] = []


def _mentions(title: str, keyword: str) -> bool:
    """True when every word of the keyword is in the title, in any order."""
    words = canonical(keyword).split()
    return bool(words) and set(words) <= set(canonical(title).split())


def matches(job: Job, prefs: Preferences) -> bool:
    if job.geo_eligibility is None:
        return False
    if prefs.remote_regions and job.geo_eligibility not in prefs.remote_regions:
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
