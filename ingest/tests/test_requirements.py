import json
from pathlib import Path

from factories import raw_job

from jobhub_ingest.normalize import normalize
from jobhub_ingest.sources import dealls, glints, kalibrr

FIXTURES = Path(__file__).parent / "fixtures"


def load(name):
    return json.loads((FIXTURES / f"{name}.json").read_text(encoding="utf-8"))


def test_normalize_reads_the_whole_description_not_just_the_snippet():
    job = normalize(raw_job(description="x " * 600 + "Minimum 3 years of experience in Python"), {})
    assert (job.min_years, job.skills) == (3, ["Python"])
    assert "Python" not in job.description_snippet


def test_glints_states_years_skills_and_category():
    item = load("glints")["props"]["pageProps"]["initialJobs"]["jobsInPage"][0] | {
        "minYearsOfExperience": 3,
        "maxYearsOfExperience": 5,
        "hierarchicalJobCategory": {"name": "Full Stack Developer"},
        "skills": [{"skill": {"name": "React.js"}, "mustHave": True}],
    }
    job = normalize(glints.parse(item), {})
    assert (job.min_years, job.max_years, job.category) == (3, 5, "fullstack")
    assert (job.fresh_grad, job.skills) == (False, ["React"])


def test_glints_fifty_years_means_no_maximum():
    item = load("glints")["props"]["pageProps"]["initialJobs"]["jobsInPage"][0] | {
        "minYearsOfExperience": 0,
        "maxYearsOfExperience": 50,
    }
    job = normalize(glints.parse(item), {})
    assert (job.min_years, job.max_years, job.fresh_grad) == (0, None, True)


def test_kalibrr_false_fresh_grad_flag_is_not_an_answer():
    items = load("kalibrr")["props"]["pageProps"]["jobs"]
    open_to_fresh = [normalize(kalibrr.parse(i), {}).fresh_grad for i in items]
    for item, fresh in zip(items, open_to_fresh, strict=True):
        assert fresh is (True if item["isOpenToFreshGrads"] else None)


def test_dealls_states_skills_but_its_broad_group_is_not_a_category():
    item = load("dealls")["data"]["docs"][0] | {
        "skills": [{"name": "Excel"}, {"name": "Python"}],
        "jobRoleCategorySlug": "it-and-software-engineering",
    }
    job = normalize(dealls.parse(item), {})
    assert job.skills == ["Excel", "Python"]
    assert job.category == "other"  # a packaging job, whatever group the board filed it under
    assert job.min_years is None
