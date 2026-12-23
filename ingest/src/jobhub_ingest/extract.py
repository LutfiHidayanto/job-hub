"""What a listing asks for: category, years of experience, fresh graduates and skills.

Plain word rules in English and Indonesian. What a source states comes first; the title and
description fill the gaps. None always means "the listing did not say".
"""

import html
import json
import re
from collections.abc import Sequence
from pathlib import Path

# Shared with the web app and the recommender, so a skill is spelled one way everywhere.
SKILLS_FILE = Path(__file__).resolve().parents[3] / "web" / "src" / "lib" / "skills.json"
MAX_SKILLS = 30
MAX_YEARS = 15  # anything above is a company's age or a placeholder

# Order matters: the first match wins.
_CATEGORIES = [
    ("fullstack", r"full[\s-]?stack"),
    ("mobile", r"mobile|android|ios|flutter|react native|kotlin|swift"),
    ("security", r"security|cyber\w*|penetration|soc analyst"),
    ("ai_ml", r"machine learning|ml|ai|artificial intelligence|llm|computer vision|nlp"),
    ("data", r"data(?! cent)|business intelligence|bi|analytics|database|dba"),
    ("qa", r"qa|quality assurance|quality engineer|tester|testing|sdet"),
    ("devops", r"devops|devsecops|sre|site reliability|cloud|infrastructure|platform engineer"
               r"|system administrator|sysadmin"),
    ("it_support", r"it support|help ?desk|technical support|network\w*|noc|it staff|staff it"
                   r"|it officer|teknisi it|data cent(?:er|re)"),
    ("frontend", r"front[\s-]?end|react|vue|angular|ui developer|web designer"),
    ("backend", r"back[\s-]?end|golang|java|php|laravel|node(?:\.?js)?|python|ruby|\.net"),
    ("analyst_product", r"analyst|product (?:manager|owner)|project manager|scrum master"),
]
_GENERIC = r"software|developer|programmer|web"

_NUMBER_WORDS = {"one": 1, "two": 2, "three": 3, "four": 4, "five": 5,
                 "satu": 1, "dua": 2, "tiga": 3, "empat": 4, "lima": 5}
_NUMBER = r"(?:\d{1,2}|" + "|".join(_NUMBER_WORDS) + r")"
_YEARS = re.compile(
    rf"\b(?P<low>{_NUMBER})\s*(?:\(\d{{1,2}}\)\s*)?"
    rf"(?:(?P<plus>\+)|(?:-|–|—|to|sampai|hingga|s/d)\s*(?P<high>\d{{1,2}})\s*\+?)?\s*"
    r"(?:years?|yrs?|tahun|thn)\b",
    re.IGNORECASE,
)
_EXPERIENCE = re.compile(r"experience|\bexp\b|pengalaman", re.IGNORECASE)
_AT_LEAST = re.compile(r"\b(?:minimum|minimal|min|at least|setidaknya)\b\.?", re.IGNORECASE)
_AGE = re.compile(r"\b(?:usia|berusia|umur|berumur|age|aged)\b|years? old", re.IGNORECASE)
_COMPANY = re.compile(
    r"\b(?:we have|we've|our company|company has|we are|we've been|established|founded"
    r"|in business|kami|perusahaan|berdiri|kontrak|contract)\b",
    re.IGNORECASE,
)
_NO_EXPERIENCE = re.compile(
    r"\bno (?:prior |previous )?(?:work )?experience (?:is )?(?:required|needed|necessary)"
    r"|\btanpa pengalaman\b|\btidak (?:harus|perlu) (?:ber)?pengalaman\b",
    re.IGNORECASE,
)
_FRESH = r"(?:fresh[\s-]?grad\w*|lulusan baru|new grad\w*)"
_FRESH_YES = re.compile(rf"\b{_FRESH}|\bentry[\s-]level\b", re.IGNORECASE)
_FRESH_NO = re.compile(rf"\b(?:not|no|bukan|tidak)\b[^.\n,]{{0,30}}\b{_FRESH}", re.IGNORECASE)
# A sentence end, but not the dot of "min." or "max.".
_BREAK = re.compile(r"[\n•;]|(?<!min\.)(?<!max\.)(?<!maks\.)(?<=[.!?])\s", re.IGNORECASE)


def plain_text(description: str | None) -> str:
    """HTML to text, keeping list items and paragraphs on their own lines."""
    if not description:
        return ""
    text = html.unescape(description)
    text = re.sub(r"(?i)</?(?:li|p|br|div|ul|ol|h[1-6]|tr)\b[^>]*>", "\n", text)
    return html.unescape(re.sub(r"<[^>]+>", " ", text))


def category(title: str, source_category: str | None = None) -> str:
    plain_title = re.sub(r"\([^)]*\)|\[[^\]]*\]", " ", title)
    # "Developer (WordPress & AI)" is not an AI job: a developer's bracket notes can't make it one.
    developer = re.search(rf"\b(?:{_GENERIC})\b", plain_title, re.IGNORECASE)
    for text in (plain_title, source_category or "", title):
        for name, pattern in _CATEGORIES:
            if text == title and developer and name == "ai_ml":
                continue
            if re.search(rf"(?<![\w])(?:{pattern})(?![\w])", text, re.IGNORECASE):
                return name
    for text in (title, source_category or ""):
        if re.search(rf"\b(?:{_GENERIC})\b", text, re.IGNORECASE):
            return "software"
    return "other"


def find_years(text: str) -> tuple[int | None, int | None]:
    """(minimum, maximum) years of experience asked for."""
    found: list[tuple[int, int | None]] = []
    for part in _BREAK.split(text):
        if _AGE.search(part) or _COMPANY.search(part):
            continue
        for match in _YEARS.finditer(part):
            stated = match["plus"] or _EXPERIENCE.search(part) or _AT_LEAST.search(part)
            if not stated:
                continue
            raw = match["low"].lower()
            low = _NUMBER_WORDS.get(raw) if raw in _NUMBER_WORDS else int(raw)
            high = int(match["high"]) if match["high"] else None
            if low <= MAX_YEARS:
                found.append((low, high if high and low <= high <= MAX_YEARS else None))
    if found:
        # The overall requirement is the largest; smaller ones are usually for a single tool.
        return max(found, key=lambda years: years[0])
    if _NO_EXPERIENCE.search(text):
        return 0, None
    return None, None


def _load_skills() -> list[dict]:
    return json.loads(SKILLS_FILE.read_text(encoding="utf-8"))


_SKILLS = _load_skills()
_BY_NAME = {
    term.lower(): skill["name"]
    for skill in _SKILLS
    for term in (skill["name"], *skill["aliases"])
}


def _patterns() -> list[tuple[re.Pattern, str]]:
    terms = []
    for skill in _SKILLS:
        names = list(skill["aliases"])
        if not (skill.get("aliasesOnly") or skill.get("inList")):
            names.append(skill["name"])
        flags = 0 if skill.get("caseSensitive") else re.IGNORECASE
        for term in names:
            pattern = rf"(?<![\w+#]){re.escape(term)}(?![\w+#])"
            terms.append((len(term), re.compile(pattern, flags), skill["name"]))
        if skill.get("inList"):
            # "Go" is a skill only next to list punctuation: "Go, Rust" or "PHP/Go".
            name = re.escape(skill["name"])
            pattern = rf"(?:(?<=, )|(?<=/)|(?<=\())(?:{name})(?![\w+#])|(?<![\w+#]){name}(?=[,/)])"
            terms.append((len(skill["name"]), re.compile(pattern), skill["name"]))
    # Longest first, so "React Native" is taken before "React" can see it.
    return [(pattern, name) for _, pattern, name in sorted(terms, key=lambda t: -t[0])]


_PATTERNS = _patterns()


def find_skills(text: str) -> list[str]:
    """Known skills named in the text, spelled as in skills.json, A to Z."""
    found = set()
    for pattern, name in _PATTERNS:
        text, count = pattern.subn(" | ", text)
        if count:
            found.add(name)
    return sorted(found, key=str.lower)


def _named_skills(names: Sequence[str]) -> list[str]:
    """The source's own skill names, mapped to ours where we know them."""
    return [_known(name.strip()) for name in names if name.strip()]


def _known(name: str) -> str:
    # "Go (Golang)" and "Amazon Web Services (AWS)" are known by either half.
    for candidate in (name, *re.split(r"[()]", name)):
        if found := _BY_NAME.get(candidate.strip().lower()):
            return found
    return name


def extract(
    title: str,
    description: str | None,
    *,
    seniority: str | None = None,
    source_category: str | None = None,
    source_skills: Sequence[str] = (),
    source_min: int | None = None,
    source_max: int | None = None,
    source_fresh: bool | None = None,
) -> dict:
    """The requirement columns of a job."""
    text = plain_text(description)
    low, high = (source_min, source_max) if source_min is not None else find_years(text)
    both = f"{title}\n{text}"
    if source_fresh:
        fresh = True
    elif _FRESH_NO.search(both):
        fresh = False
    elif _FRESH_YES.search(both) or seniority in ("intern", "fresh_graduate") or low == 0:
        fresh = True
    else:
        fresh = False if low else None
    # The source's list first (it is in order of importance), then anything else in the text.
    skills = list(dict.fromkeys([*_named_skills(source_skills), *find_skills(both)]))
    return {
        "category": category(title, source_category),
        "min_years": low,
        "max_years": high,
        "fresh_grad": fresh,
        "skills": skills[:MAX_SKILLS] or None,
    }
