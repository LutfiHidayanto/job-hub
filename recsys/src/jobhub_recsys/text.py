"""Turning jobs and the match profile into text, and reading skills and limits out of it."""

import json
import re
from collections.abc import Mapping, Sequence
from pathlib import Path
from typing import Any

# The same list ingest and the web app use, so a skill matches under any spelling.
_SKILLS_FILE = Path(__file__).resolve().parents[3] / "web" / "src" / "lib" / "skills.json"
_CANONICAL = {
    term.lower(): skill["name"].lower()
    for skill in json.loads(_SKILLS_FILE.read_text(encoding="utf-8"))
    for term in (skill["name"], *skill["aliases"])
}
_TEXT_SKILLS = 10


def _canonical(skill: str) -> str:
    return _CANONICAL.get(skill.strip().lower(), skill.strip().lower())


def job_text(row: Mapping[str, Any]) -> str:
    """The text a job is embedded from: title first, as the model reads only ~128 tokens."""
    skills = row.get("skills")
    parts = [
        row.get("title"),
        f"Skills: {', '.join(skills[:_TEXT_SKILLS])}" if skills else None,
        row.get("company"),
        row.get("location"),
        row.get("description_snippet"),
    ]
    return ". ".join(str(part).strip() for part in parts if part and str(part).strip())


def profile_facets(skills: list[str], summary: str) -> list[str]:
    """What a job is scored against: each line of the summary, plus the skills as one more.

    One blended vector for everything you want scores a specialist job (say ML) low because it
    is far from the average of all your interests; separate facets let a job match its closest one.
    """
    facets = [line.strip() for line in summary.splitlines() if line.strip()]
    if skills:
        facets.append(f"Skills: {', '.join(skills)}.")
    return facets


def matched_skills(skills: list[str], text: str, job_skills: Sequence[str] = ()) -> list[str]:
    """The profile skills the job asks for, or names in its text as whole words."""
    asked = {_canonical(skill) for skill in job_skills}
    found = []
    for skill in skills:
        pattern = rf"(?<![\w+#]){re.escape(skill)}(?![\w+#])"
        if _canonical(skill) in asked or re.search(pattern, text, re.IGNORECASE):
            found.append(skill)
    return found


_COUNTRY = r"(?:the\s+)?(?:us|u\.s\.|usa|united states|canada|uk|united kingdom|eu|europe)"
_ZONE = r"(?:est|edt|pst|pdt|cst|cdt|cet|pt|et)"

# (pattern, note). Matched against lower-cased text.
_RULES = [
    (
        r"\b(?:us|u\.s\.|usa|united states|uk|eu|canada)[\s-]*(?:only|based only|residents? only)",
        "country only",
    ),
    (
        rf"must\s+(?:be\s+)?(?:located|based|reside|live|resident)\s+(?:in|within)\s+{_COUNTRY}\b",
        "must live in one country",
    ),
    (rf"authori[sz]ed\s+to\s+work\s+in\s+{_COUNTRY}\b", "work authorization required"),
    (
        rf"\b(?:overlap|working hours|work hours|hours|time\s*zone)\b[^.]{{0,40}}\b{_ZONE}\b",
        "timezone requirement",
    ),
    (rf"\b{_ZONE}\b[^.]{{0,15}}\b(?:hours|time\s*zone|overlap)\b", "timezone requirement"),
]

_LABELS = {"country only": "Country only", "must live in one country": "Must live in one country"}


def _country_only(snippet: str) -> str:
    """ "us only" -> "US only", "united states only" -> "United States only"."""
    country = re.sub(r"[\s-]*(?:based only|residents? only|only)$", "", snippet).strip()
    shown = country.upper() if len(country) <= 3 or country == "u.s." else country.title()
    return f"{shown} only"


def restriction_note(text: str) -> str | None:
    """A short warning when the text limits where or when you can work, else None."""
    lowered = text.lower()
    notes: list[str] = []
    for pattern, label in _RULES:
        match = re.search(pattern, lowered)
        if match:
            snippet = match.group(0).strip()
            note = f'{_LABELS.get(label, label.capitalize())}: "{snippet}"'
            if label == "country only":
                note = _country_only(snippet)
            if note not in notes:
                notes.append(note)
    return "; ".join(notes) if notes else None
