import pytest

from jobhub_recsys.text import job_text, matched_skills, profile_facets, restriction_note


def test_job_text_puts_the_title_first_and_skips_blanks():
    row = {
        "title": "Backend Engineer",
        "company": "Acme",
        "location": None,
        "description_snippet": "Python <b>APIs</b>",
    }
    assert job_text(row) == "Backend Engineer. Acme. Python <b>APIs</b>"


def test_each_summary_line_is_its_own_facet_and_the_skills_are_one_more():
    summary = "ML engineer: NLP, PyTorch\n\n  Backend developer: FastAPI  \n"
    assert profile_facets(["Python", "Django"], summary) == [
        "ML engineer: NLP, PyTorch",
        "Backend developer: FastAPI",
        "Skills: Python, Django.",
    ]


def test_a_profile_with_only_skills_or_only_a_summary_still_has_facets():
    assert profile_facets(["Go"], "") == ["Skills: Go."]
    assert profile_facets([], "Backend work") == ["Backend work"]
    assert profile_facets([], "  \n ") == []


def test_matched_skills_use_whole_words_and_keep_the_profile_spelling():
    text = "We use Python, Go and C++ with PostgreSQL. No javascript here, only Django."
    assert matched_skills(["Python", "Go", "C++", "Java", "PostgreSQL", "django"], text) == [
        "Python",
        "Go",
        "C++",
        "PostgreSQL",
        "django",
    ]


def test_matched_skills_do_not_match_inside_other_words():
    assert matched_skills(["Go", "R", "Java"], "Good ranger writing JavaScript") == []


def test_restriction_flags_a_country_only_listing():
    assert "US only" in restriction_note("Remote (US only)")
    assert restriction_note("Must be located in the United States")
    assert restriction_note("You must be authorized to work in the US")
    assert restriction_note("Candidates must reside in Canada")


def test_restriction_flags_a_timezone_requirement():
    assert restriction_note("Overlap with EST working hours required")
    assert restriction_note("PST time zone preferred, work during PST hours")


def test_restriction_is_none_for_open_listings():
    assert restriction_note("Remote, worldwide. Work from anywhere.") is None
    assert restriction_note("Our users in the US love it; the team is in Jakarta") is None
    assert restriction_note("") is None


def test_country_only_wording():
    assert restriction_note("united states only") == "United States only"
    assert restriction_note("UK only role") == "UK only"


def test_job_text_puts_stated_skills_right_after_the_title():
    # The model reads only the start, so the skills must not sit behind a long snippet.
    row = {"title": "Developer", "company": "Acme", "skills": ["React", "Go"]}
    assert job_text(row) == "Developer. Skills: React, Go. Acme"


def test_a_job_skill_counts_under_any_of_its_spellings():
    profile = ["React", "REST API", "Tailwind", "Rust"]
    found = matched_skills(profile, "nothing here", ["React.js", "RESTful API", "Tailwind CSS"])
    assert found == ["React", "REST API", "Tailwind"]


def test_an_indonesian_company_is_not_a_timezone():
    assert restriction_note("Flexible working hours at PT Maju Jaya") is None
    assert restriction_note("PT Alpha working hours Monday to Friday") is None
    assert restriction_note("Working hours 9am PT Maju Jaya") is None
    assert restriction_note("Work hours: 40, et al") is None
    assert restriction_note("Available 9am-5pm PT") == 'Timezone requirement: "9am-5pm pt"'


def test_the_us_with_dots_is_a_country_and_contact_us_is_not():
    assert restriction_note("Must be authorized to work in the U.S. without sponsorship")
    assert restriction_note("Must be located in the U.S.")
    assert restriction_note("U.S. only") == "U.S. only"
    assert restriction_note("For questions contact us only through email") is None


def test_a_skill_that_is_also_a_word_needs_to_look_like_a_skill():
    assert matched_skills(["Go"], "Ready to go the extra mile in our Go-to-market team") == []
    assert matched_skills(["R", "Spring"], "Staff R&D, starting in spring") == []
    assert matched_skills(["Go", "Spring"], "PHP/Go, Spring Boot") == ["Go", "Spring"]


def test_a_province_is_not_the_java_language():
    assert matched_skills(["Java"], "Data Analyst. Acme. Bandung, West Java, Indonesia") == []
    assert matched_skills(["Java"], "Java developer. Acme. Bandung, West Java") == ["Java"]


def test_a_skill_is_found_in_the_text_under_its_other_names():
    assert matched_skills(["Node.js"], "We use NodeJS and React") == ["Node.js"]


@pytest.mark.parametrize(
    "text",
    [
        "Must overlap at least 4 hours with ET",
        "ET business hours required",
        "Working hours: PT time zone",
        "Core hours 9-5 PT",
        "9am-5pm ET Monday to Friday",
        "9am-5pm PT Monday to Friday",
    ],
)
def test_pacific_and_eastern_hours_are_still_a_timezone(text):
    assert restriction_note(text).startswith("Timezone requirement")


def test_a_case_sensitive_skill_is_not_found_in_ordinary_words():
    assert matched_skills(["Ruby"], "Build safety guard rails for LLM apps") == []
    assert matched_skills(["ruby"], "Ruby on Rails developer") == ["ruby"]
