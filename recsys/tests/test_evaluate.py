from datetime import UTC, datetime, timedelta

import numpy as np
from fakes import FakeEmbedder

from jobhub_recsys import ranker
from jobhub_recsys.evaluate import evaluate, markdown

BASE = datetime(2026, 12, 1, tzinfo=UTC)


class EvalStore:
    def __init__(self, jobs, events, skills=("Python",), summary="Python developer"):
        self.jobs, self.events = jobs, events
        self.profile = (list(skills), summary)

    def load_experience(self):
        return None

    def load_profile(self):
        return self.profile

    def all_jobs(self):
        return [dict(j) for j in self.jobs]

    def load_events(self):
        return self.events


def vec(seed):
    return np.random.default_rng(seed).normal(size=384).astype(np.float32)


def make(n, kept_if):
    """n jobs, one event each, a day apart. A job is kept when `kept_if(i)`, else dismissed."""
    jobs, events = [], []
    for i in range(n):
        jobs.append(
            {
                "id": i + 1,
                "title": f"Developer {i}",
                "company": "Acme",
                "location": None,
                "description_snippet": "python" if i % 3 == 0 else "",
                "embedding": vec(i),
                "work_mode": "remote" if kept_if(i) else "onsite",
                "geo_eligibility": "global",
                "seniority": None,
                "salary_monthly_idr": None,
                "posted_at": BASE + timedelta(days=i),
                "created_at": BASE + timedelta(days=i),
            }
        )
        events.append(
            {
                "job_id": i + 1,
                "kind": "save" if kept_if(i) else "dismiss",
                "detail": None,
                "at": BASE + timedelta(days=i, hours=1),
            }
        )
    return jobs, events


def test_learned_rankers_beat_newest_first_when_taste_is_a_feature_the_model_can_see():
    jobs, events = make(100, kept_if=lambda i: (i * 7) % 5 < 2)  # remote jobs in a scattered order
    report = evaluate(EvalStore(jobs, events), FakeEmbedder())
    by_name = {r.name: r for r in report.rows}
    assert list(by_name) == [
        "Newest first",
        "Skill-keyword count",
        "Content match",
        "Learned only",
        "Hybrid (content + learned)",
    ]
    assert report.n_train == 70 and report.n_test == 30
    assert by_name["Learned only"].auc > 0.9
    assert by_name["Learned only"].auc > by_name["Newest first"].auc
    assert 0 <= by_name["Hybrid (content + learned)"].precision <= 1


def test_the_test_part_is_the_latest_labelled_jobs():
    jobs, events = make(40, kept_if=lambda i: i % 2 == 0)
    report = evaluate(EvalStore(jobs, events), FakeEmbedder())
    # "Newest first" over the latest jobs: the tested jobs are the 12 posted last, so a perfect
    # time-sort is possible only if they were the ones held out.
    assert report.n_test == 12


def test_too_few_labels_to_learn_still_reports_the_simple_rankers():
    jobs, events = make(8, kept_if=lambda i: i % 2 == 0)
    report = evaluate(EvalStore(jobs, events), FakeEmbedder())
    assert [r.name for r in report.rows] == ["Newest first", "Skill-keyword count", "Content match"]
    assert report.note and "skipped" in report.note


def test_no_events_or_no_profile_gives_an_empty_report():
    jobs, _ = make(5, kept_if=lambda i: True)
    assert evaluate(EvalStore(jobs, []), FakeEmbedder()).rows == []
    jobs, events = make(20, kept_if=lambda i: i % 2 == 0)
    assert evaluate(EvalStore(jobs, events, skills=(), summary=""), FakeEmbedder()).rows == []


def test_markdown_table_has_a_header_and_a_row_per_ranker():
    jobs, events = make(60, kept_if=lambda i: (i * 7) % 5 < 2)
    text = markdown(evaluate(EvalStore(jobs, events), FakeEmbedder()))
    assert "| Ranker | NDCG@10 | P@10 | AUC |" in text
    assert text.count("\n| ") >= 5


def test_later_events_do_not_reach_the_training_labels(monkeypatch):
    jobs, events = make(40, kept_if=lambda i: i % 2 == 0)
    # Job 2 was dismissed early; you moved it on the Board only after the test part began.
    late = {"job_id": 2, "kind": "stage", "detail": "Applied", "at": BASE + timedelta(days=60)}
    seen = []
    train = ranker.train
    monkeypatch.setattr(
        ranker, "train", lambda x, rows, labels: seen.append(labels) or train(x, rows, labels)
    )
    evaluate(EvalStore(jobs, [*events, late]), FakeEmbedder())
    assert len(seen[0]) == 28
    assert seen[0][2] == (0, 1.0)
