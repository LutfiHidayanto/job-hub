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
    ("data", r"data(?! (?:cent|entry))|business intelligence|bi|analytics|database|dba"),
    ("qa", r"qa|quality assurance|quality engineer|tester|testing|sdet"),
    ("devops", r"devops|devsecops|sre|site reliability|cloud|infrastructure|platform engineer"
               r"|system administrator|sysadmin"),
    ("it_support", r"it support|help ?desk|technical support|network\w*|noc|it staff|staff it"
                   r"|it officer|teknisi it|data cent(?:er|re)"),
    ("frontend", r"front[\s-]?end|(?:react|vue|angular)(?:\.?js)?|ui developer|web designer"),
    ("backend", r"back[\s-]?end|golang|go(?= (?:developer|engineer|programmer))"
                r"|(?<!west )(?<!east )(?<!central )java"
                r"|php|laravel|node(?:\.?js)?|python|ruby|(?:asp|vb)?\.net"),
    ("analyst_product", r"analyst|product (?:manager|owner)|project manager|scrum master"),
]
_GENERIC = r"software|developer|programmer|web"

_NUMBER_WORDS = {"one": 1, "two": 2, "three": 3, "four": 4, "five": 5,
                 "satu": 1, "dua": 2, "tiga": 3, "empat": 4, "lima": 5}
_NUMBER = r"(?:\d{1,2}|" + "|".join(_NUMBER_WORDS) + r")"
_YEARS = re.compile(
    # "1.5 years" is read as 1, never as 5.
    rf"(?<!\d[.,])\b(?P<low>{_NUMBER})(?:[.,]\d)?\s*(?:\((?:\d{{1,2}}|[a-z]+)\)\s*)?"
    r"(?:(?P<plus>\+|or more\b|atau lebih\b)"
    r"|(?P<to>-|–|—|to|sampai|hingga|s/d|s\.d\.|or|atau|and|dan)"
    rf"\s*(?P<high>{_NUMBER})(?:[.,]\d)?\s*(?:\((?:\d{{1,2}}|[a-z]+)\)\s*)?\+?)?\s*"
    r"(?:years?|yrs?|tahun|thn)\b\.?",
    re.IGNORECASE,
)
_BETWEEN = re.compile(r"\b(?:between|antara)\s*$", re.IGNORECASE)
_EXPERIENCE = re.compile(r"experience|\bexp\b|pengalaman", re.IGNORECASE)
_AT_LEAST = re.compile(r"\b(?:minimum|minimal|min|at least|setidaknya)\b\.?", re.IGNORECASE)
# These look only at the words right around a number, not at the whole sentence.
_AGE_BEFORE = re.compile(
    r"\b(?:usia|berusia|umur|berumur|aged?)\b(?:[^,;\d]|\d+\s*(?:and|dan)\s*){0,30}$",
    re.IGNORECASE,
)
_AGE_AFTER = re.compile(r"^\s*(?:old\b|of age\b)", re.IGNORECASE)
_HISTORY_BEFORE = re.compile(
    r"\b(?:we have|we've|we bring|company has|our team has|established|founded|berdiri"
    r"|kami (?:telah|sudah|memiliki)|kontrak|contract)\b[^,]{0,25}$",
    re.IGNORECASE,
)
# "1 year contract", but not "3 years contract management experience".
_HISTORY_AFTER = re.compile(
    r"^\s*(?:in business\b|(?:contract|kontrak|degree)\b(?!\s+(?:\w+\s+){0,2}experience))",
    re.IGNORECASE,
)
# "With over 12 years of experience, Acme is a leading fintech" is about the company.
_WITH_OVER = re.compile(r"\bwith (?:over|more than)\s*$", re.IGNORECASE)
_COMPANY_AFTER = re.compile(
    r"^\s*(?:of )?experience\b[^.,]{0,40},\s*"
    r"(?!\s|you|th(?:is|e)\b|our ideal\b|candidate|applicant)"
    r"[^.,]{1,40}?\b(?:is|are|has)\b",
    re.IGNORECASE,
)
_UP_TO = re.compile(
    r"(?:<|\bmax(?:imum|imal)?\b|\bmaks(?:imal|imum)?\b|\bup to|\bless than|\bno more than|\bunder"
    r"|\bkurang dari)\.?\s*$",
    re.IGNORECASE,
)
_NO_EXPERIENCE = re.compile(
    r"\bno (?:prior |previous )?(?:work )?experience (?:is )?(?:required|needed|necessary)"
    r"|\btanpa pengalaman\b|\btidak (?:harus|perlu) (?:ber)?pengalaman\b",
    re.IGNORECASE,
)
_FRESH = r"(?:fresh[\s-]?grad\w*|lulusan baru|new grad\w*)"
_FRESH_YES = re.compile(rf"\b{_FRESH}|\bentry[\s-]level\b", re.IGNORECASE)
# Only wording that turns them away: "not only seniors but also fresh graduates" does not.
_FRESH_NO = re.compile(
    rf"(?:\bnot (?:open|suitable|accepting|accept|hiring|considering|for)\b[^.\n,]{{0,20}}"
    rf"|\bno |\bbukan (?:untuk )?|\btidak (?:menerima|(?:diperuntukkan )?(?:untuk|bagi)"
    rf"|terbuka (?:untuk|bagi)) ){_FRESH}"
    rf"|\bnot (?:an? )?entry[\s-]level\b"
    rf"|{_FRESH}[^.\n,]{{0,20}}\b(?:need not apply|not (?:eligible|accepted|considered|allowed)"
    r"|tidak (?:diterima|diperkenankan))",
    re.IGNORECASE,
)
# "You will mentor new grads" says nothing about who may apply.
_MENTORED = re.compile(
    rf"\bmentor(?:ing)?\b(?! for\b| untuk\b)[^.,;\n]{{0,30}}{_FRESH}", re.IGNORECASE
)
# A sentence end, but not the dot of "min.", "max.", "s.d." or of "yrs." in mid-sentence.
_BREAK = re.compile(
    r"[\n•;]|(?<!min\.)(?<!max\.)(?<!maks\.)(?<!s\.d\.)(?<=[.!?])"
    r"(?:(?<!yrs\.)(?<!yr\.)(?<!thn\.)|(?=\s(?-i:[A-Z])))\s",
    re.IGNORECASE,
)


def plain_text(description: str | None) -> str:
    """HTML to text, keeping list items and paragraphs on their own lines."""
    if not description:
        return ""
    text = html.unescape(description)
    text = re.sub(r"(?i)</?(?:li|p|br|div|ul|ol|h[1-6]|tr)\b[^>]*>", "\n", text)
    # A letter must follow, or "latency < 100ms" would swallow the text up to the next tag.
    return html.unescape(re.sub(r"</?[a-z][^>]*>|<!--.*?-->", " ", text, flags=re.I | re.S))


def category(title: str, source_category: str | None = None) -> str:
    plain_title = re.sub(r"\([^)]*\)|\[[^\]]*\]", " ", title)
    # "Developer (WordPress & AI)" is not an AI job: a developer's bracket notes can't make it one.
    developer = re.search(rf"\b(?:{_GENERIC})\b", plain_title, re.IGNORECASE)
    passes = ((plain_title, False), (source_category or "", False), (title, True))
    for text, bracket_notes in passes:
        for name, pattern in _CATEGORIES:
            if bracket_notes and developer and name == "ai_ml":
                continue
            if re.search(rf"(?<![\w])(?:{pattern})(?![\w])", text, re.IGNORECASE):
                return name
    for text in (title, source_category or ""):
        if re.search(rf"\b(?:{_GENERIC})\b", text, re.IGNORECASE):
            return "software"
    return "other"


def _number(word: str) -> int:
    return _NUMBER_WORDS.get(word.lower()) or int(word)


def find_years(text: str) -> tuple[int | None, int | None]:
    """(minimum, maximum) years of experience asked for."""
    found: list[tuple[int, int | None]] = []
    for part in _BREAK.split(text):
        for match in _YEARS.finditer(part):
            before, after = part[: match.start()], part[match.end() :]
            if _AGE_BEFORE.search(before) or _AGE_AFTER.search(after):
                continue
            if _HISTORY_BEFORE.search(before) or _HISTORY_AFTER.search(after):
                continue
            if _WITH_OVER.search(before) and _COMPANY_AFTER.search(after):
                continue
            up_to = _UP_TO.search(before)
            stated = match["plus"] or _EXPERIENCE.search(part) or _AT_LEAST.search(part)
            if not (stated or up_to):
                continue
            low = _number(match["low"])
            high = _number(match["high"]) if match["high"] else None
            joined = (match["to"] or "").lower()
            if (joined in ("and", "dan") and not _BETWEEN.search(before)) or (
                joined in ("and", "dan", "or", "atau") and high < low
            ):
                low, high = high, None  # "Java 8 and 3 years": only the last number counts years
            if up_to:
                if _EXPERIENCE.search(part) and low <= MAX_YEARS:
                    found.append((0, low))
            elif low <= MAX_YEARS:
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


# "West Java" is a province.
_NOT_AFTER = {"Java": "(?<!west )(?<!east )(?<!central )"}
# A capital letter at the start of a sentence does not make these a technology.
_ALSO_ENGLISH = {
    "React": "to|quickly|swiftly|fast|promptly|positively|well",
    "Swift": "response|action|resolution|and",
}


def _patterns() -> list[tuple[re.Pattern, str]]:
    terms = []
    for skill in _SKILLS:
        names = list(skill["aliases"])
        if not (skill.get("aliasesOnly") or skill.get("inList")):
            names.append(skill["name"])
        flags = 0 if skill.get("caseSensitive") else re.IGNORECASE
        for term in names:
            pattern = rf"(?<![\w+#]){_NOT_AFTER.get(term, '')}{re.escape(term)}(?![\w+#])"
            if term in _ALSO_ENGLISH:
                pattern += rf"(?!\s+(?:{_ALSO_ENGLISH[term]})\b)"
            terms.append((len(term), re.compile(pattern, flags), skill["name"]))
        if skill.get("inList"):
            # "Go" is a skill only next to list punctuation ("Go, Rust", "PHP/Go") or
            # in a job title ("Go Developer").
            name = re.escape(skill["name"])
            pattern = (
                rf"(?:(?<=, )|(?<=/)|(?<=\())(?:{name})(?![\w+#])"
                rf"|(?<![\w+#]){name}(?=\s?/|\)|,\s*[A-Z.|]|\s(?:Developer|Engineer|Programmer)\b)"
            )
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
    welcome = _FRESH_YES.search(_MENTORED.sub(" ", both))
    if source_fresh:
        fresh = True
    elif _FRESH_NO.search(both):
        fresh = False
    elif welcome or seniority in ("intern", "fresh_graduate") or low == 0:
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
