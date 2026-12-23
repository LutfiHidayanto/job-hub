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
