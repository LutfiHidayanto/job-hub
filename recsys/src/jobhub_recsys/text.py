"""Turning jobs and the match profile into text, and reading skills and limits out of it."""

import json
import re
from collections.abc import Mapping, Sequence
from pathlib import Path
from typing import Any

# The same list ingest and the web app use, so a skill matches under any spelling.
_SKILLS_FILE = Path(__file__).resolve().parents[3] / "web" / "src" / "lib" / "skills.json"
_SKILLS = json.loads(_SKILLS_FILE.read_text(encoding="utf-8"))
_CANONICAL = {
    term.lower(): skill["name"].lower()
    for skill in _SKILLS
    for term in (skill["name"], *skill["aliases"])
}
_BY_NAME = {skill["name"].lower(): skill for skill in _SKILLS}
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


def _word(term: str) -> str:
    # "West Java" is a province.
    province = "(?<!west )(?<!east )(?<!central )" if term.lower() == "java" else ""
    return rf"(?<![\w+#]){province}{re.escape(term)}(?![\w+#])"


def _text_pattern(skill: str) -> str:
    """How a profile skill shows up in a text, with the rules of ingest's extract.py."""
    known = _BY_NAME.get(_canonical(skill))
    if known is None:
        return _word(skill)
    terms = [_word(alias) for alias in known["aliases"]]
    name = re.escape(known["name"])
    if known.get("inList"):
        # "Go" is a skill only next to list punctuation, spelled with its capital.
        terms.append(rf"(?-i:(?:(?<=, )|(?<=/)|(?<=\()){name}(?![\w+#]))")
        terms.append(rf"(?-i:(?<![\w+#]){name}(?=\s?/|\)|,\s*[A-Z.|]))")
        terms.append(rf"(?-i:(?<![\w+#]){name}(?=\s(?:Developer|Engineer|Programmer)\b))")
    elif not known.get("aliasesOnly"):
        terms.append(_word(known["name"]))
    pattern = "|".join(terms)
    # "guard rails" is not Rails.
    return f"(?-i:{pattern})" if known.get("caseSensitive") else pattern


def matched_skills(skills: list[str], text: str, job_skills: Sequence[str] = ()) -> list[str]:
    """The profile skills the job asks for, or names in its text as whole words."""
    asked = {_canonical(skill) for skill in job_skills}
    found = []
    for skill in skills:
        if _canonical(skill) in asked or re.search(_text_pattern(skill), text, re.IGNORECASE):
            found.append(skill)
    return found


_COUNTRY = r"(?:the\s+)?(?:us|u\.s\.|usa|united states|canada|uk|united kingdom|eu|europe)"
# "PT Maju Jaya" is a company, so PT counts only in capitals and with no name after it.
_PT = r"PT(?!\.?\s+(?!Mon|Tue|Wed|Thu|Fri)[A-Z])"
_ZONE = rf"(?:est|edt|pst|pdt|cst|cdt|cet|(?-i:ET|{_PT}))"

# (pattern, note). Case is ignored, except where US, UK and EU must be capitals.
_RULES = [
    (
        r"\b(?:(?-i:US|UK|EU)|u\.s\.|usa|united states|canada)[\s-]*"
        r"(?:only|based only|residents? only)",
        "country only",
    ),
    (
        rf"must\s+(?:be\s+)?(?:located|based|reside|live|resident)\s+(?:in|within)\s+{_COUNTRY}(?!\w)",
        "must live in one country",
    ),
    (rf"authori[sz]ed\s+to\s+work\s+in\s+{_COUNTRY}(?!\w)", "work authorization required"),
    (
        rf"\b(?:overlap|working hours|work hours|hours|time\s*zone)\b[^.]{{0,40}}\b{_ZONE}\b",
        "timezone requirement",
    ),
    # "9am-5pm PT", but not "9am PT Maju Jaya".
    (
        r"\b(?:\d{1,2}(?::\d\d)?\s*(?:am|pm)?\s*(?:-|–|to)\s*)?\d{1,2}(?::\d\d)?\s*(?:am|pm)"
        rf"\s*(?-i:ET|{_PT})\b",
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
    notes: list[str] = []
    for pattern, label in _RULES:
        match = re.search(pattern, text, re.IGNORECASE)
        if match:
            snippet = match.group(0).strip().lower()
            note = f'{_LABELS.get(label, label.capitalize())}: "{snippet}"'
            if label == "country only":
                note = _country_only(snippet)
            if note not in notes:
                notes.append(note)
    return "; ".join(notes) if notes else None
