import numpy as np
from fakes import FakeEmbedder

from jobhub_recsys.rank import run
from jobhub_recsys.store import Scored


class MemoryStore:
    def __init__(self, skills, summary, jobs):
        self.profile = (skills, summary)
        self.jobs = jobs
        self.scored: list[Scored] = []

    def load_profile(self):
        return self.profile

    def all_jobs(self):
        return [dict(job) for job in self.jobs]

    def save_embeddings(self, vectors):
        for job in self.jobs:
            if job["id"] in vectors:
                job["embedding"] = vectors[job["id"]]

    def save_scores(self, scored):
        self.scored = scored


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
