"""Offline evaluation: how well does each ranker order the jobs you later saved or dismissed?

The labelled jobs are split by time, the earliest 70% to learn from and the latest 30% to test on,
so a ranker never sees the future. Only jobs you reacted to can be tested (no event means no
label), so this measures how well each ranker orders the jobs you saw, not the whole database.
Relevance: stage move 3, save 2, open 1, dismissed 0.
"""

import logging
import os
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import datetime
from typing import Any

import numpy as np

from . import ranker
from .embedder import Embedder
from .metrics import auc, ndcg_at_k, precision_at_k
from .rank import signals
from .store import DbStore, Store, make_engine
from .text import profile_facets

log = logging.getLogger(__name__)
TRAIN_SHARE = 0.7
K = 10


@dataclass(frozen=True)
class Row:
    name: str
    ndcg: float | None
    precision: float
    auc: float | None


@dataclass(frozen=True)
class Report:
    rows: list[Row]
    n_train: int
    n_test: int
    n_test_kept: int
    note: str | None = None


def _first_seen(events: Sequence[dict[str, Any]]) -> dict[int, datetime]:
    first: dict[int, datetime] = {}
    for event in events:
        at = event["at"]
        if event["job_id"] not in first or at < first[event["job_id"]]:
            first[event["job_id"]] = at
    return first


def _timestamp(job: dict[str, Any]) -> float:
    moment = job.get("posted_at") or job.get("created_at")
    return moment.timestamp() if moment else 0.0


def evaluate(store: Store, embedder: Embedder) -> Report:
    skills, summary = store.load_profile()
    facets = profile_facets(skills, summary)
    jobs = [job for job in store.all_jobs() if job["embedding"] is not None]
    events = store.load_events()
    labelled = {j: v for j, v in ranker.labels(events).items() if j in {x["id"] for x in jobs}}
    if not facets or not labelled:
        return Report([], 0, 0, 0, "no match profile or no labelled jobs yet")

    first = _first_seen(events)
    order = sorted(labelled, key=lambda job_id: first[job_id])
    cut = max(1, round(len(order) * TRAIN_SHARE))
    train_ids, test_ids = set(order[:cut]), order[cut:]
    if len(test_ids) < 2:
        return Report(
            [], len(train_ids), len(test_ids), 0, "too few labelled jobs to hold some out"
        )

    content, reasons, restrictions = signals(
        jobs, facets, skills, embedder, store.load_experience()
    )
    # What you did to a training job after the test part began is the future too.
    start = first[test_ids[0]]
    known = ranker.labels([event for event in events if event["at"] < start])
    train_labels = {j: label for j, label in known.items() if j in train_ids}
    kept = {j for j, (y, _) in train_labels.items() if y}
    dropped = set(train_labels) - kept
    features = ranker.feature_matrix(
        jobs, content, reasons, [n is not None for n in restrictions], len(skills), kept, dropped
    )
    model = ranker.train(features, jobs, train_labels)

    position = {job["id"]: i for i, job in enumerate(jobs)}
    rows_idx = [position[j] for j in test_ids]
    gains = [labelled[j][1] if labelled[j][0] else 0.0 for j in test_ids]
    relevant = [labelled[j][0] for j in test_ids]

    rankers: dict[str, np.ndarray] = {
        "Newest first": np.array([_timestamp(jobs[i]) for i in rows_idx]),
        "Skill-keyword count": np.array([float(len(reasons[i])) for i in rows_idx]),
        "Content match": content[rows_idx],
    }
    note = None
    if model is None:
        note = "too few labels in the training part to learn: learned and hybrid rows are skipped"
    else:
        learned = ranker.predict(model, features[rows_idx])
        rankers["Learned only"] = learned
        rankers["Hybrid (content + learned)"] = ranker.final_scores(
            content[rows_idx], learned, model.n_labels
        )
    rows = [_row(name, scores, gains, relevant) for name, scores in rankers.items()]
    return Report(rows, len(train_ids), len(test_ids), sum(relevant), note)


def _row(name: str, scores: np.ndarray, gains: list[float], relevant: list[int]) -> Row:
    s = [float(x) for x in scores]
    return Row(name, ndcg_at_k(s, gains, K), precision_at_k(s, relevant, K), auc(s, relevant))


def markdown(report: Report) -> str:
    def fmt(value: float | None) -> str:
        return "n/a" if value is None else f"{value:.3f}"

    lines = [
        f"Trained on the {report.n_train} earliest labelled jobs, tested on the latest "
        f"{report.n_test} ({report.n_test_kept} kept, "
        f"{report.n_test - report.n_test_kept} dismissed).",
        "",
        f"| Ranker | NDCG@{K} | P@{K} | AUC |",
        "|---|---|---|---|",
        *(f"| {r.name} | {fmt(r.ndcg)} | {fmt(r.precision)} | {fmt(r.auc)} |" for r in report.rows),
    ]
    if report.note:
        lines += ["", f"Note: {report.note}."]
    return "\n".join(lines)


def main() -> None:
    logging.basicConfig(level=logging.WARNING)
    url = os.environ.get("DATABASE_URL")
    if not url:
        raise SystemExit("jobhub-eval: DATABASE_URL is not set")
    from .embedder import FastEmbedder

    print(markdown(evaluate(DbStore(make_engine(url)), FastEmbedder())))
