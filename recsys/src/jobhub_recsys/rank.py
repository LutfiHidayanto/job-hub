"""Embeds new jobs and scores every job against the match profile."""

import logging
import os
from datetime import UTC, datetime, timedelta

import numpy as np

from . import ranker
from .embedder import Embedder
from .score import best_scores, experience_adjusted
from .store import DbStore, Scored, Store, make_engine
from .text import job_text, matched_skills, profile_facets, restriction_note

log = logging.getLogger(__name__)
BATCH = 64


def run(store: Store, embedder: Embedder) -> int:
    """Returns how many jobs were scored (0 when the match profile is empty)."""
    skills, summary = store.load_profile()
    facets = profile_facets(skills, summary)
    if not facets:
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
    content, reasons, restrictions = signals(
        jobs, facets, skills, embedder, store.load_experience()
    )

    labelled = ranker.labels(store.load_events())
    known = {job["id"] for job in jobs}
    labelled = {job_id: label for job_id, label in labelled.items() if job_id in known}
    features = ranker.feature_matrix(
        jobs,
        content,
        reasons,
        [note is not None for note in restrictions],
        len(skills),
        {i for i, (y, _) in labelled.items() if y},
        {i for i, (y, _) in labelled.items() if not y},
    )
    model = ranker.train(features, jobs, labelled)
    learned = ranker.predict(model, features) if model else None
    final = ranker.final_scores(content, learned, model.n_labels if model else 0)
    if model:
        log.info(
            "ranker: %d labels (%d kept, %d dismissed), cv auc %s, weight %.2f",
            model.n_labels,
            model.n_positive,
            model.n_negative,
            f"{model.cv_auc:.2f}" if model.cv_auc is not None else "n/a",
            ranker.blend_weight(model.n_labels),
        )
        remember_model(store, model)
    else:
        log.info(
            "ranker: %d labelled job(s), too few to learn from; content score only", len(labelled)
        )

    store.save_scores(
        [
            Scored(job_id=job["id"], score=float(score), reasons=found, restriction=note)
            for job, score, found, note in zip(jobs, final, reasons, restrictions, strict=True)
        ]
    )
    log.info("scored %d job(s)", len(jobs))
    return len(jobs)


def signals(
    jobs: list[dict],
    facets: list[str],
    skills: list[str],
    embedder: Embedder,
    experience: int | None = None,
) -> tuple[np.ndarray, list[list[str]], list[str | None]]:
    """Per job: content score, profile skills it mentions and any location or timezone limit."""
    content = best_scores(embedder.embed(facets), np.stack([job["embedding"] for job in jobs]))
    content = experience_adjusted(content, jobs, experience)
    texts = [job_text(job) for job in jobs]
    reasons = [
        matched_skills(skills, text, job.get("skills") or ())
        for job, text in zip(jobs, texts, strict=True)
    ]
    return content, reasons, [restriction_note(t) for t in texts]


def remember_model(store: Store, model: ranker.Model) -> None:
    """Keeps a history row only when the labels changed or the last model is over 7 days old."""
    latest = store.latest_model()
    stale = latest is None or latest[1] != model.n_labels
    stale = stale or datetime.now(UTC) - latest[0] > timedelta(days=7)
    if stale:
        store.save_model(model.weights(), model.metrics(), model.n_labels)


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")
    url = os.environ.get("DATABASE_URL")
    if not url:
        raise SystemExit("jobhub-rank: DATABASE_URL is not set")
    from .embedder import FastEmbedder

    run(DbStore(make_engine(url)), FastEmbedder())
