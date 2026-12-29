"""Turns a RawJob into a Job: geo eligibility, seniority, salary and the dedupe hash."""

import hashlib
import html
import re
import unicodedata

from .extract import extract
from .models import Job, RawJob
from .money import monthly_idr

WIB_OFFSET = 7
MAX_HOURS_FROM_WIB = 2
SNIPPET_LENGTH = 500

# A whole region value: "Anywhere in the US" must not count.
_GLOBAL = r"(?:fully )?(?:remote )?(?:worldwide|anywhere|global)(?: in the world)?(?: remote)?"
_INDONESIA = r"indonesia"
_APAC = r"apac|asia|asia[- ]pacific|sea|south[- ]?east asia"
_SENIORITY = [
    # First match wins, so "Senior" beats a stray "intern" elsewhere in the title.
    (
        "senior",
        # Bare "staff" means an ordinary employee in Indonesian titles.
        r"senior|sr|lead|principal|head(?! office)|manager|director|architect|vp"
        r"|staff(?: [\w-]+){0,3} engineer",
    ),
    ("mid", r"mid|mid[- ]level|intermediate"),
    ("intern", r"intern|internship|magang"),
    ("fresh_graduate", r"fresh graduate|new grad|graduate|trainee|odp|entry[- ]level"),
    ("junior", r"junior|jr|associate"),
]
# "Product Manager Intern" is an internship; "Internship Program Manager" is not.
_MANAGER_INTERN = r"^magang\b|manager(?:\s+|\s*[-–(\[/]\s*)intern(?:ship)?\b(?!\s+\w)"
# Places a user may list in Settings, with the other names listings use for them.
PLACE_ALIASES = {
    "jakarta": ["dki jakarta"],
    "yogyakarta": ["jogja", "sleman", "bantul", "diy"],
    "west java": ["jawa barat", "bandung", "bekasi", "depok", "bogor", "cimahi"],
    "central java": ["jawa tengah", "semarang", "solo", "surakarta"],
    "east java": ["jawa timur", "surabaya", "malang", "sidoarjo"],
}
_PROVINCES = {"west java", "jawa barat", "central java", "jawa tengah", "east java", "jawa timur"}
_COMPANY_SUFFIXES = {"inc", "llc", "ltd", "limited", "gmbh", "corp", "co", "pt", "tbk", "pte"}


def has_word(pattern: str, text: str) -> bool:
    return re.search(rf"\b(?:{pattern})\b", text, re.IGNORECASE) is not None


def canonical(text: str) -> str:
    """Lowercase words only, with common spelling variants joined."""
    text = unicodedata.normalize("NFKC", text).lower()
    text = re.sub(r"\b(full|front|back)[\s-]+(stack|end)\b", r"\1\2", text)
    return " ".join(re.findall(r"[\w+#]+", text))


def _mentions_place(text: str, term: str) -> bool:
    return f" {canonical(term)} " in f" {canonical(text)} "


def place_matches(location: str | None, places: list[str]) -> bool:
    """True when the location names one of the places, or a known alias of it."""
    if not places:
        return True
    if not location:
        return False
    for place in places:
        names = [place, *PLACE_ALIASES.get(canonical(place), [])]
        if any(_mentions_place(location, name) for name in names):
            return True
    return False


def place_key(location: str | None) -> str:
    """The same city under different spellings gets one key, for the dedupe hash.

    Keep in step with placeKey() in web/src/lib/place.ts.
    """
    if not location:
        return ""
    # Listings give the city before the province, so the first part that names a place wins.
    parts = location.split(",")
    for index, part in enumerate(parts):
        for key, aliases in PLACE_ALIASES.items():
            for name in (key, *aliases):
                if _mentions_place(part, name):
                    if name in _PROVINCES:
                        # "Karawang, Jawa Barat" is not "Cirebon, Jawa Barat".
                        return _city(parts[0]) if index else key
                    # Jakarta's districts and cities are one place; in other provinces,
                    # Bandung and Depok are different jobs.
                    return key if key in ("jakarta", "yogyakarta") else canonical(name)
    return canonical(location)


def _city(part: str) -> str:
    """"Kabupaten Karawang" and "Karawang" are one place."""
    return re.sub(r"^(?:kota|kabupaten|kab) ", "", canonical(part))


def geo_eligibility(regions: list[str]) -> str | None:
    """'global', 'apac' or 'id'; None when someone in Indonesia can't apply."""
    text = ", ".join(r for r in regions if r.strip())
    if not text:
        return "global"
    if has_word(_INDONESIA, text):
        return "id"
    # Western Asia is the Middle East.
    if has_word(_APAC, re.sub(r"western asia", " ", text, flags=re.IGNORECASE)):
        return "apac"
    if any(re.fullmatch(_GLOBAL, canonical(part)) for part in re.split(r"[,;/|]", text)):
        return "global"
    return None


def timezone_overlap(utc_offsets: list[float]) -> bool | None:
    if not utc_offsets:
        return None
    return any(abs(offset - WIB_OFFSET) <= MAX_HOURS_FROM_WIB for offset in utc_offsets)


def seniority(title: str, stated: str | None) -> str | None:
    if re.search(_MANAGER_INTERN, title.strip(), re.IGNORECASE):
        return "intern"
    for text in (title, stated or ""):
        for level, pattern in _SENIORITY:
            if has_word(pattern, text):
                return level
    return None


def dedupe_hash(company: str, title: str, place: str) -> str:
    company_words = canonical(company).split()
    while len(company_words) > 1 and company_words[-1] in _COMPANY_SUFFIXES:
        company_words.pop()
    if len(company_words) > 1 and company_words[0] == "pt":
        company_words.pop(0)
    title = re.sub(r"[(\[][^)\]]*remote[^)\]]*[)\]]", " ", title, flags=re.IGNORECASE)
    title = re.sub(r"\s*[-–—,|]\s*(?:fully )?remote\s*$", "", title, flags=re.IGNORECASE)
    key = "|".join([" ".join(company_words), canonical(title), canonical(place)])
    return hashlib.sha256(key.encode()).hexdigest()


def snippet(description: str | None) -> str | None:
    if not description:
        return None
    text = " ".join(html.unescape(re.sub(r"<[^>]+>", " ", description)).split())
    return text[:SNIPPET_LENGTH] or None


def normalize(raw: RawJob, rates: dict[str, float]) -> Job:
    local = raw.track != "remote"
    work_mode = raw.work_mode if local else "remote"
    on_site = work_mode != "remote"
    level = seniority(raw.title, raw.seniority)
    if not local:
        geo = geo_eligibility(raw.regions)
    else:
        # A local board lists jobs open to people in Indonesia.
        geo = "onsite" if on_site else "id"
    return Job(
        # Boards word the same eligibility differently, so hash the bucket, not the text.
        dedupe_hash=dedupe_hash(
            raw.company, raw.title, place_key(raw.location) if on_site else "remote"
        ),
        source=raw.source,
        source_job_id=raw.source_job_id,
        track=raw.track,
        title=raw.title,
        company=raw.company,
        location=raw.location or ", ".join(raw.regions) or None,
        geo_eligibility=geo,
        work_mode=work_mode,
        timezone_overlap=timezone_overlap(raw.utc_offsets),
        seniority=level,
        salary_raw=raw.salary_raw,
        salary_monthly_idr=monthly_idr(
            raw.salary_min, raw.salary_max, raw.salary_currency, raw.salary_period, rates
        ),
        deadline_at=raw.deadline_at,
        posted_at=raw.posted_at,
        apply_url=raw.apply_url,
        description_snippet=snippet(raw.description),
        **extract(
            raw.title,
            raw.description,
            seniority=level,
            source_category=raw.category,
            source_skills=raw.skills,
            source_min=raw.min_years,
            source_max=raw.max_years,
            source_fresh=raw.fresh_grad,
        ),
    )
