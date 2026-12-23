from datetime import UTC, datetime

import numpy as np
from fakes import FakeEmbedder

from jobhub_recsys.rank import run
from jobhub_recsys.score import experience_adjusted
from jobhub_recsys.store import Scored


class MemoryStore:
    def __init__(self, skills, summary, jobs):
        self.profile = (skills, summary)
        self.jobs = jobs
        self.scored: list[Scored] = []
        self.events: list[dict] = []
        self.models: list[tuple] = []
        self.experience: int | None = None

    def load_profile(self):
        return self.profile

    def load_experience(self):
        return self.experience

    def all_jobs(self):
        return [dict(job) for job in self.jobs]

    def save_embeddings(self, vectors):
        for job in self.jobs:
            if job["id"] in vectors:
                job["embedding"] = vectors[job["id"]]

    def save_scores(self, scored):
        self.scored = scored

    def load_events(self):
        return self.events

    def latest_model(self):
        return (datetime.now(UTC), self.models[-1][2]) if self.models else None

    def save_model(self, weights, metrics, n_labels):
        self.models.append((weights, metrics, n_labels))


def job(id, title, snippet="", embedding=None):
    return {
        "id": id,
        "title": title,
        "company": "Acme",
        "location": None,
        "description_snippet": snippet,
        "embedding": embedding,
    }


def test_scores_related_jobs_higher_and_explains_why():
    store = MemoryStore(
        ["Python", "Django"],
        "Backend developer",
        [
            job(1, "Backend Python Developer", "Django REST APIs, remote (US only)"),
            job(2, "Accounting Manager", "ledger audit tax"),
        ],
    )
    assert run(store, FakeEmbedder()) == 2
    by_id = {s.job_id: s for s in store.scored}
    assert by_id[1].score > by_id[2].score
    assert by_id[1].reasons == ["Python", "Django"]
    assert by_id[1].restriction == "US only"
    assert by_id[2].reasons == [] and by_id[2].restriction is None


def test_only_jobs_without_an_embedding_are_embedded():
    stored = np.zeros(384, dtype=np.float32)
    stored[0] = 1.0
    store = MemoryStore(["Python"], "", [job(1, "Old", embedding=stored), job(2, "New Python job")])
    embedder = FakeEmbedder()
    run(store, embedder)
    assert embedder.calls[0] == ["New Python job. Acme"]  # the one new job
    assert embedder.calls[1] == ["Skills: Python."]  # the profile facets
    assert len(embedder.calls) == 2
    assert store.jobs[1]["embedding"] is not None


def test_an_empty_profile_scores_nothing_and_does_not_embed():
    store = MemoryStore([], "  ", [job(1, "Backend Python Developer")])
    embedder = FakeEmbedder()
    assert run(store, embedder) == 0
    assert store.scored == [] and embedder.calls == []


def test_no_jobs_is_fine():
    assert run(MemoryStore(["Python"], "", []), FakeEmbedder()) == 0


def test_a_job_scores_by_its_best_matching_facet():
    store = MemoryStore(
        [],
        "Machine learning engineer pytorch nlp\nAccounting manager ledger audit",
        [job(1, "Accounting Manager", "ledger audit"), job(2, "Cooking Chef", "restaurant")],
    )
    run(store, FakeEmbedder())
    by_id = {s.job_id: s for s in store.scored}
    assert by_id[1].score > 0.8  # matches the second facet exactly, not the first
    assert by_id[1].score > by_id[2].score


def many_jobs(n):
    return [
        {
            **job(i + 1, f"Developer {i}", "python"),
            "work_mode": "remote" if i % 2 == 0 else "onsite",
        }
        for i in range(n)
    ]


def test_with_no_events_the_score_is_the_content_ranking_and_no_model_is_stored():
    store = MemoryStore(
        ["Python"],
        "Backend developer",
        [
            job(1, "Backend Python Developer", "python"),
            job(2, "Accounting Manager", "ledger"),
        ],
    )
    run(store, FakeEmbedder())
    by_id = {s.job_id: s.score for s in store.scored}
    assert by_id[1] == 1.0 and by_id[2] == 0.0
    assert store.models == []


def test_events_train_a_model_that_is_stored_once_per_label_count():
    jobs = many_jobs(40)
    store = MemoryStore(["Python"], "Python developer", jobs)
    for j in jobs[:30]:
        store.events.append(
            {
                "job_id": j["id"],
                "kind": "save" if j["work_mode"] == "remote" else "dismiss",
                "detail": None,
            }
        )
    run(store, FakeEmbedder())
    run(store, FakeEmbedder())  # same labels: no second history row
    assert len(store.models) == 1
    weights, metrics, n_labels = store.models[0]
    assert n_labels == 30 and metrics["n_positive"] == 15
    assert weights["coefficients"][weights["features"].index("remote")] > 0
    scores = {s.job_id: s.score for s in store.scored}
    remote_mean = sum(scores[j["id"]] for j in jobs[30:] if j["work_mode"] == "remote")
    onsite_mean = sum(scores[j["id"]] for j in jobs[30:] if j["work_mode"] != "remote")
    assert remote_mean > onsite_mean  # the held-out jobs follow the learned preference (a bit)


def test_events_for_jobs_that_no_longer_exist_are_ignored():
    jobs = many_jobs(5)
    store = MemoryStore(["Python"], "Python developer", jobs)
    store.events = [{"job_id": 999, "kind": "save", "detail": None}]
    assert run(store, FakeEmbedder()) == 5


def test_a_job_asking_for_more_experience_than_you_have_scores_lower():
    jobs = [
        {**job(1, "Python Developer"), "min_years": 5},
        {**job(2, "Python Developer"), "min_years": 1},
    ]
    store = MemoryStore(["Python"], "", jobs)
    store.experience = 1
    run(store, FakeEmbedder())
    by_id = {s.job_id: s.score for s in store.scored}
    assert by_id[2] > by_id[1]


def test_years_are_ignored_until_you_say_how_many_you_have():
    content = np.array([0.5, 0.5])
    jobs = [{"min_years": 9}, {"min_years": None}]
    assert list(experience_adjusted(content, jobs, None)) == [0.5, 0.5]
    # The penalty stops growing, so a great match is not buried for one big number.
    assert list(experience_adjusted(content, jobs, 0)) == [0.25, 0.5]
