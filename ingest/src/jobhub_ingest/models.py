from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class RawJob(BaseModel):
    """What a source module returns. apply_url is the listing page on the source's own site."""

    model_config = ConfigDict(str_strip_whitespace=True)

    source: str
    source_job_id: str | None = None
    title: str = Field(min_length=1)
    company: str = Field(min_length=1)
    apply_url: str = Field(pattern=r"^https?://")
    location: str | None = None
    # Countries or regions applicants may be in; empty means no restriction.
    regions: list[str] = []
    utc_offsets: list[float] = []
    seniority: str | None = None
    salary_min: float | None = None
    salary_max: float | None = None
    salary_currency: str | None = None
    salary_period: str | None = None
    salary_raw: str | None = None
    posted_at: datetime | None = None
    deadline_at: datetime | None = None
    description: str | None = None


class Job(BaseModel):
    """A row of the jobs table."""

    dedupe_hash: str
    source: str
    source_job_id: str | None
    track: str
    title: str
    company: str
    location: str | None
    geo_eligibility: str | None
    work_mode: str
    timezone_overlap: bool | None
    seniority: str | None
    hiring_type: str | None = None
    salary_raw: str | None
    salary_monthly_idr: int | None
    deadline_at: datetime | None
    posted_at: datetime | None
    apply_url: str
    description_snippet: str | None
