import html
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator


class RawJob(BaseModel):
    """What a source module returns. apply_url is the listing page on the source's own site."""

    model_config = ConfigDict(str_strip_whitespace=True)

    source: str
    source_job_id: str | None = None
    title: str = Field(min_length=1)
    company: str = Field(min_length=1)
    apply_url: str = Field(pattern=r"^https?://")
    # "remote" for the remote boards; "id_private" or "cpns_bumn" for local sources.
    track: str = "remote"
    # "remote", "hybrid" or "onsite". Only read for local tracks.
    work_mode: str = "remote"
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
    # What the source itself states about requirements; extract.py fills the gaps.
    category: str | None = None
    skills: list[str] = []
    min_years: int | None = None
    max_years: int | None = None
    fresh_grad: bool | None = None

    @field_validator("title", "company", "location", "salary_raw", mode="before")
    @classmethod
    def _unescape(cls, value):
        """Some feeds send HTML entities in plain-text fields."""
        return html.unescape(value) if isinstance(value, str) else value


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
    category: str | None = None
    min_years: int | None = None
    max_years: int | None = None
    fresh_grad: bool | None = None
    skills: list[str] | None = None
