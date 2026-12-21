"""Embeds new jobs and scores every job against the match profile."""

import logging
import os

import numpy as np

from .embedder import Embedder
from .score import cosine_scores
from .store import DbStore, Scored, Store, make_engine
from .text import job_text, matched_skills, profile_text, restriction_note

log = logging.getLogger(__name__)
BATCH = 64


def run(store: Store, embedder: Embedder) -> int:
    """Returns how many jobs were scored (0 when the match profile is empty)."""
    skills, summary = store.load_profile()
    query = profile_text(skills, summary)
    if not query:
        log.warning("the match profile is empty (Settings), so nothing was scored")
        return 0

    jobs = store.all_jobs()
    missing = [job for job in jobs if job["embedding"] is None]
    for start in range(0, len(missing), BATCH):
        chunk = missing[start : start + BATCH]
        vectors = embedder.embed([job_text(job) for job in chunk])
        store.save_embeddings(
            {job["id"]: vector for job, vector in zip(chunk, vectors, strict=True)}
        )
        for job, vector in zip(chunk, vectors, strict=True):
            job["embedding"] = vector
    log.info("embedded %d new job(s)", len(missing))

    if not jobs:
        return 0
    profile_vector = embedder.embed([query])[0]
    scores = cosine_scores(profile_vector, np.stack([job["embedding"] for job in jobs]))
    store.save_scores(
        [
            Scored(
                job_id=job["id"],
                score=float(score),
                reasons=matched_skills(skills, job_text(job)),
                restriction=restriction_note(job_text(job)),
            )
            for job, score in zip(jobs, scores, strict=True)
        ]
    )
    log.info("scored %d job(s)", len(jobs))
    return len(jobs)


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")
    url = os.environ.get("DATABASE_URL")
    if not url:
        raise SystemExit("jobhub-rank: DATABASE_URL is not set")
    from .embedder import FastEmbedder

    run(DbStore(make_engine(url)), FastEmbedder())
