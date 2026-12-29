from datetime import UTC, datetime

import numpy as np
import pytest

from jobhub_recsys import ranker

NOW = datetime(2026, 12, 21, tzinfo=UTC)


def event(job_id, kind):
    return {"job_id": job_id, "kind": kind, "detail": None}


def test_labels_keep_the_strongest_positive_and_a_dismiss_only_without_one():
    events = [
        event(1, "open"),
        event(1, "save"),
        event(1, "stage"),
        event(2, "dismiss"),
        event(3, "open"),
        event(3, "dismiss"),  # opened, then dismissed: still kept
        event(4, "save"),
    ]
    assert ranker.labels(events) == {1: (1, 3.0), 2: (0, 1.0), 3: (1, 1.0), 4: (1, 2.0)}


def test_percentile_ranks_scale_to_zero_one():
    assert ranker.percentile(np.array([5.0, 1.0, 3.0])).tolist() == [1.0, 0.0, 0.5]
    assert ranker.percentile(np.array([2.0])).tolist() == [0.0]


def test_blend_weight_grows_with_labels_up_to_one():
    assert ranker.blend_weight(0) == 0
    assert ranker.blend_weight(50) == 0.25
    assert ranker.blend_weight(500) == 1.0


def make_jobs(n, seed=0):
    rng = np.random.default_rng(seed)
    jobs = []
    for i in range(n):
        jobs.append(
            {
                "id": i + 1,
                "embedding": rng.normal(size=8).astype(np.float32),
                "work_mode": "remote" if i % 2 == 0 else "onsite",
                "geo_eligibility": "global" if i % 2 == 0 else "onsite",
                "seniority": "senior" if i % 5 == 0 else "junior",
                "salary_monthly_idr": 1 if i % 3 == 0 else None,
                "posted_at": datetime(2026, 12, 10, tzinfo=UTC),
            }
        )
    return jobs


def build(jobs, content, kept=frozenset(), dropped=frozenset()):
    n = len(jobs)
    return ranker.feature_matrix(
        jobs, content, [[] for _ in range(n)], [False] * n, 3, set(kept), set(dropped), NOW
    )


def test_feature_matrix_reads_the_job_fields():
    jobs = make_jobs(2)
    jobs[1]["seniority"] = "intern"
    x = build(jobs, np.array([0.5, 0.2]))
    column = {name: x[:, i] for i, name in enumerate(ranker.FEATURES)}
    assert column["content"].tolist() == [0.5, 0.2]
    assert column["remote"].tolist() == [1.0, 0.0]
    assert column["senior"].tolist() == [1.0, 0.0]
    assert column["entry_level"].tolist() == [0.0, 1.0]
    assert column["has_salary"].tolist() == [1.0, 0.0]
    assert column["age"][0] == pytest.approx(11 / 30)
    assert x.shape == (2, len(ranker.FEATURES))


def test_taste_ignores_the_job_itself():
    a = np.array([1.0, 0.0])
    b = np.array([0.0, 1.0])
    jobs = [
        {"id": 1, "embedding": a},
        {"id": 2, "embedding": a},
        {"id": 3, "embedding": b},
        {"id": 4, "embedding": b},
    ]
    taste = ranker._taste(
        np.stack([j["embedding"] for j in jobs]),
        np.array([True, True, False, False]),
        np.array([False, False, True, True]),
    )
    # Job 1 is kept and sits with the other kept job: +1 (itself is not counted), -0 for dismissed.
    assert taste.tolist() == pytest.approx([1.0, 1.0, -1.0, -1.0])


def test_the_ranker_learns_a_preference_planted_in_synthetic_data():
    jobs = make_jobs(120)
    content = np.random.default_rng(1).uniform(0.2, 0.6, size=len(jobs))  # no signal here
    # The user keeps remote jobs and dismisses onsite ones; only 80 jobs have events.
    labelled = {job["id"]: (int(job["work_mode"] == "remote"), 2.0) for job in jobs[:80]}
    kept = {i for i, (y, _) in labelled.items() if y}
    dropped = set(labelled) - kept
    x = build(jobs, content, kept, dropped)
    model = ranker.train(x, jobs, labelled)
    assert model is not None and model.n_labels == 80
    assert model.coefficients[ranker.FEATURES.index("remote")] > 0
    assert model.cv_auc is not None and model.cv_auc > 0.9
    held_out = ranker.predict(model, x[80:])
    remote = np.array([j["work_mode"] == "remote" for j in jobs[80:]])
    assert held_out[remote].mean() > held_out[~remote].mean() + 0.3


def test_too_few_labels_or_one_class_means_no_model():
    jobs = make_jobs(30)
    x = build(jobs, np.zeros(30))
    assert ranker.train(x, jobs, {j["id"]: (1, 2.0) for j in jobs[:20]}) is None  # one class only
    assert ranker.train(x, jobs, {j["id"]: (j["id"] % 2, 2.0) for j in jobs[:6]}) is None  # too few


def test_final_scores_are_content_only_without_a_model_and_learned_at_full_trust():
    content = np.array([0.1, 0.9, 0.5])
    learned = np.array([0.9, 0.1, 0.5])
    assert ranker.final_scores(content, None, 0).tolist() == [0.0, 1.0, 0.5]
    assert ranker.final_scores(content, learned, 200).tolist() == [1.0, 0.0, 0.5]
    mixed = ranker.final_scores(content, learned, 100)
    assert mixed.tolist() == pytest.approx([0.5, 0.5, 0.5])


def test_equal_scores_get_equal_percentiles():
    assert ranker.percentile(np.array([1.0, 1.0, 1.0])).tolist() == [0.0, 0.0, 0.0]
    assert ranker.percentile(np.array([2.0, 1.0, 2.0, 3.0, 0.0])).tolist() == [0.5, 0.25, 0.5, 1, 0]
