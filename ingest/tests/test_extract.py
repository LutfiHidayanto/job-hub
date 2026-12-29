import pytest

from jobhub_ingest.extract import category, extract, find_skills, find_years, plain_text


@pytest.mark.parametrize(
    ("title", "expected"),
    [
        ("Full Stack Developer", "fullstack"),
        ("Fullstack Engineer (React/Node)", "fullstack"),
        ("Senior Android Developer", "mobile"),
        ("React Native Engineer", "mobile"),
        ("Machine Learning Engineer", "ai_ml"),
        ("AI Engineer", "ai_ml"),
        ("Data Analyst", "data"),
        ("Database Administrator", "data"),
        ("QA Automation Engineer (Python)", "qa"),
        ("Cyber Security Analyst", "security"),
        ("DevOps Engineer", "devops"),
        ("Site Reliability Engineer", "devops"),
        ("IT Support Staff", "it_support"),
        ("Network Engineer", "it_support"),
        ("Front-End Developer", "frontend"),
        ("Back End Engineer", "backend"),
        ("Senior Java Developer", "backend"),
        ("System Analyst", "analyst_product"),
        ("Product Manager", "analyst_product"),
        ("Software Engineer", "software"),
        ("Web Programmer", "software"),
        ("Sales Representative", "other"),
        ("Business Development", "other"),
    ],
)
def test_category_from_title(title, expected):
    assert category(title) == expected


def test_source_category_helps_only_a_vague_title():
    assert category("Software Engineer", "Full Stack Developer") == "fullstack"
    assert category("Staff IT", "IT Support") == "it_support"
    assert category("Mobile Developer", "Full Stack Developer") == "mobile"


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("Minimum 5 years of experience in Software Engineering.", (5, None)),
        ("3+ years building web applications", (3, None)),
        ("1-3 years of experience", (1, 3)),
        ("2 to 4 yrs experience with React", (2, 4)),
        ("Memiliki minimal 2 tahun pengalaman kerja sebagai Software Engineer.", (2, None)),
        ("Pengalaman min. 3 tahun di bidang IT", (3, None)),
        ("Berpengalaman 1 - 2 tahun", (1, 2)),
        ("At least two (2) years of experience", (2, None)),
        ("No experience required", (0, None)),
        ("Tanpa pengalaman, kami ajarkan", (0, None)),
        # The overall requirement wins over one for a single tool.
        ("5 years of software experience. 2 years experience with AWS.", (5, None)),
        # Not experience: an age, the company's history, a contract length.
        ("Usia maksimal 30 tahun", (None, None)),
        ("Berusia 20-30 tahun, berpengalaman di bidang IT", (None, None)),
        ("Must be at least 18 years old", (None, None)),
        ("We have 10 years of experience serving clients", (None, None)),
        ("10 years in business", (None, None)),
        ("Kontrak 1 tahun", (None, None)),
    ],
)
def test_years_of_experience(text, expected):
    assert find_years(text) == expected


def test_years_stay_in_their_own_list_item():
    html = "<ul><li>Usia maks 27 tahun</li><li>Pengalaman minimal 1 tahun</li></ul>"
    assert find_years(plain_text(html)) == (1, None)


@pytest.mark.parametrize(
    ("description", "kwargs", "expected"),
    [
        ("Fresh graduates are welcome to apply", {}, True),
        ("Terbuka untuk fresh graduate, pengalaman 1 tahun lebih disukai", {}, True),
        ("Lulusan baru dipersilakan melamar", {}, True),
        ("Not open for fresh graduates", {}, False),
        ("Tidak menerima fresh graduate", {}, False),
        ("Minimum 2 years of experience", {}, False),
        ("0-1 years of experience", {}, True),
        ("Build things", {"seniority": "intern"}, True),
        ("Build things", {"source_fresh": True}, True),
        ("Build things", {}, None),
    ],
)
def test_fresh_graduates(description, kwargs, expected):
    assert extract("Developer", description, **kwargs)["fresh_grad"] is expected


def test_source_years_come_before_the_description():
    found = extract("Developer", "5 years of experience", source_min=1, source_max=3)
    assert (found["min_years"], found["max_years"]) == (1, 3)


def test_skills_are_found_and_spelled_one_way():
    text = "Experience with ReactJS, NodeJS, Golang, postgres and RESTful APIs."
    assert find_skills(text) == ["Go", "Node.js", "PostgreSQL", "React", "REST API"]


def test_longer_skill_names_win():
    assert find_skills("React Native and JavaScript") == ["JavaScript", "React Native"]


def test_go_is_a_word_unless_it_sits_in_a_list():
    assert find_skills("Ready to go the extra mile. Go and apply!") == []
    assert find_skills("Familiar with Go, C++, or Rust") == ["C++", "Go", "Rust"]


def test_ordinary_words_are_not_skills():
    text = "You will excel at your job, react quickly and express ideas with swift replies."
    assert find_skills(text) == []


def test_source_skills_are_mapped_and_unknown_ones_kept():
    found = extract(
        "Developer", None, source_skills=["React.js", "Go / Golang", "Welding", "react.js"]
    )
    assert found["skills"] == ["React", "Go", "Welding"]


def test_nothing_stated_stays_empty():
    assert extract("Developer", None) == {
        "category": "software",
        "min_years": None,
        "max_years": None,
        "fresh_grad": None,
        "skills": None,
    }


@pytest.mark.parametrize(
    ("title", "expected"),
    [
        ("Data Center Engineer L2", "it_support"),
        ("AI Security Engineer", "security"),
        # What is in brackets is a side note; the rest of the title says what the job is.
        ("Web Developer (WordPress & AI)", "software"),
        ("Developer (Android)", "mobile"),
    ],
)
def test_category_mistakes_seen_in_real_listings(title, expected):
    assert category(title) == expected


def test_source_skills_with_brackets_are_recognised():
    names = ["Go (Golang)", "Amazon Web Services (AWS)", "Natural Language Processing (NLP)"]
    found = extract("Developer", None, source_skills=names)
    assert found["skills"] == ["Go", "AWS", "Natural Language Processing (NLP)"]


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        # Words about a company or a contract elsewhere in the sentence are not about the number.
        ("We are looking for a developer with 3+ years of experience.", (3, None)),
        ("Kami mencari kandidat dengan pengalaman minimal 2 tahun.", (2, None)),
        ("Minimum 2 years of experience in a contract role", (2, None)),
        ("Usia 25 tahun, pengalaman 2 tahun", (2, None)),
        ("Our team has 10 years of experience", (None, None)),
        # An upper limit is not a minimum.
        ("Max 2 years of experience", (0, 2)),
        ("Up to 2 years experience", (0, 2)),
        ("less than 1 year experience", (0, 1)),
        ("Pengalaman maksimal 3 tahun", (0, 3)),
        # A decimal is not its last digit.
        ("1.5 years experience", (1, None)),
        ("Pengalaman 2,5 tahun", (2, None)),
    ],
)
def test_years_mistakes_found_in_review(text, expected):
    assert find_years(text) == expected


@pytest.mark.parametrize(
    ("description", "expected"),
    [
        ("No experience needed - fresh graduates welcome", True),
        ("Tidak menutup kemungkinan bagi fresh graduate", True),
        ("Not only seniors but also fresh graduates may apply", True),
        ("Fresh graduates are not eligible", False),
        ("We do not accept fresh graduates", False),
        ("No fresh graduates", False),
    ],
)
def test_fresh_graduate_negations(description, expected):
    assert extract("Developer", description)["fresh_grad"] is expected


@pytest.mark.parametrize("title", ["AI Developer", "Machine Learning Software Engineer"])
def test_ai_developers_are_ai_jobs(title):
    assert category(title) == "ai_ml"


@pytest.mark.parametrize(
    "text", ["React quickly to incidents", "Swift response to tickets", "Excellent. Go, see"]
)
def test_capitalised_english_words_are_not_skills(text):
    assert find_skills(text) == []


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("Pengalaman kerja minimal 1 (satu) tahun di bidang IT", (1, None)),
        ("Minimum 5 (five) years of experience", (5, None)),
        ("between 2 and 4 years of experience", (2, 4)),
        ("Pengalaman antara 2 dan 4 tahun", (2, 4)),
        ("three to five years of experience", (3, 5)),
        ("1 atau 2 tahun pengalaman", (1, 2)),
        ("2 or more years of experience", (2, None)),
        ("Pengalaman 3 s.d. 5 tahun", (3, 5)),
        ("3 yrs. experience in Java", (3, None)),
        # Two separate numbers, not a range.
        ("Experience with Java 8 and 3 years of Spring", (3, None)),
        ("Python 3 and 5 years of experience", (5, None)),
        ("Pengalaman < 2 tahun", (0, 2)),
        # Not experience asked of the reader.
        ("With over 12 years of experience, Acme is a leading fintech", (None, None)),
        ("With over 5 years of experience, you are ready to lead", (5, None)),
        ("Bachelor's (4 year degree) or equivalent experience", (None, None)),
        ("Minimum 1 year contract", (None, None)),
        ("Minimum 3 years contract management experience", (3, None)),
        ("With over 5 years of experience in Java, this role is for you", (5, None)),
        ("Kontrak 1 thn. Pengalaman min. 2 tahun", (2, None)),
        ("Contract 1 yr. Minimum 3 years experience", (3, None)),
    ],
)
def test_find_years_in_common_wordings(text, expected):
    assert find_years(text) == expected


def test_an_escaped_less_than_does_not_swallow_the_text_after_it():
    html = (
        "<ul><li>API latency &lt; 100ms</li><li>Minimum 3 years of experience</li>"
        "<li>Python, Django</li></ul><p>Nice: <b>Docker</b></p>"
    )
    found = extract("Backend Developer", html)
    assert found["min_years"] == 3
    assert {"Python", "Django", "Docker"} <= set(found["skills"])


@pytest.mark.parametrize("place", ["West Java", "East Java", "Central Java"])
def test_a_java_province_is_not_the_language(place):
    assert find_skills(f"Location: Bandung, {place}, Indonesia") == []
    assert category(f"Sales Executive - {place}") == "other"
    assert find_skills(f"Java developer in {place}") == ["Java"]


@pytest.mark.parametrize(
    ("title", "expected"),
    [
        ("ReactJS Developer", "frontend"),
        ("Vue.js Developer", "frontend"),
        ("AngularJS Developer", "frontend"),
        ("ASP.NET Developer", "backend"),
        ("VB.NET Programmer", "backend"),
        ("Go Developer", "backend"),
        ("Go To Market Manager", "other"),
        ("Data Entry Operator", "other"),
    ],
)
def test_category_from_joined_framework_names(title, expected):
    assert category(title) == expected


def test_go_in_a_job_title_is_the_language():
    assert find_skills("Go Developer") == ["Go"]


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("This is not an entry-level role. 5+ years of experience required.", False),
        ("5+ years of experience. You will mentor new grads and interns.", False),
        ("Fresh graduates need not apply", False),
        ("Tidak diperuntukkan bagi fresh graduate", False),
        ("You will get a mentor, fresh graduates welcome", True),
        ("We offer mentoring for fresh graduates", True),
    ],
)
def test_fresh_graduates_turned_away_or_only_mentioned(text, expected):
    assert extract("Developer", text)["fresh_grad"] is expected
