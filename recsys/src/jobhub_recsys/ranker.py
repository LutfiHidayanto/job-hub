"""The learned half of the recommender: logistic regression on what you saved, opened or dismissed.

Labels come from `job_events`. A job you saved, opened or moved on the Board is a positive (a move
counts most); a job you only dismissed is a negative; jobs with no events are unlabelled and
ignored, since not clicking something is not the same as rejecting it.
"""

from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any

import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
from sklearn.model_selection import StratifiedKFold, cross_val_predict

FEATURES = [
    "content",  # the embedding match score
    "skill_overlap",  # share of the profile's skills found in the job text, capped
    "entry_level",  # intern, fresh graduate or junior
    "senior",
    "remote",
    "id_or_apac",  # open to Indonesia or APAC
    "has_salary",
    "age",  # days since posted, over 30
    "restricted",  # a country or timezone limit was found
    "taste",  # closeness to what you kept minus closeness to what you dismissed
]
EVENT_WEIGHT = {"stage": 3.0, "save": 2.0, "open": 1.0, "dismiss": 1.0}
MIN_LABELS = 10
MIN_PER_CLASS = 3
FULL_TRUST_LABELS = 200  # the learned score gets full weight at this many labelled jobs


@dataclass(frozen=True)
class Model:
    coefficients: list[float]
    intercept: float
    n_labels: int
    n_positive: int
    n_negative: int
    cv_auc: float | None

    def weights(self) -> dict[str, Any]:
        return {
            "features": FEATURES,
            "coefficients": self.coefficients,
            "intercept": self.intercept,
        }

    def metrics(self) -> dict[str, Any]:
        return {
            "n_positive": self.n_positive,
            "n_negative": self.n_negative,
            "cv_auc": self.cv_auc,
        }


def labels(events: Sequence[Mapping[str, Any]]) -> dict[int, tuple[int, float]]:
    """job id -> (1 for kept or 0 for dismissed, sample weight)."""
    best: dict[int, tuple[int, float]] = {}
    dismissed: set[int] = set()
    for event in events:
        job_id, kind = event["job_id"], event["kind"]
        if kind == "dismiss":
            dismissed.add(job_id)
        elif kind in EVENT_WEIGHT:
            weight = EVENT_WEIGHT[kind]
            if job_id not in best or weight > best[job_id][1]:
                best[job_id] = (1, weight)
    for job_id in dismissed - best.keys():
        best[job_id] = (0, EVENT_WEIGHT["dismiss"])
    return best


def blend_weight(n_labels: int) -> float:
    """How much to trust the learned score: nothing without labels, everything at 200."""
    return min(1.0, n_labels / FULL_TRUST_LABELS)


def percentile(values: np.ndarray) -> np.ndarray:
    """Each value's rank scaled to 0..1 (0 for the lowest). Ties share the lower rank."""
    if len(values) < 2:
        return np.zeros(len(values))
    order = np.argsort(np.argsort(values, kind="stable"), kind="stable")
    return order / (len(values) - 1)


def _taste(embeddings: np.ndarray, kept: np.ndarray, dropped: np.ndarray) -> np.ndarray:
    """Per job: closeness to kept jobs minus closeness to dismissed ones, itself left out."""
    norms = np.linalg.norm(embeddings, axis=1, keepdims=True)
    unit = embeddings / np.where(norms == 0, 1, norms)

    def closeness(mask: np.ndarray) -> np.ndarray:
        count = mask.sum() - mask  # others in the group, for each job
        total = unit[mask].sum(axis=0) if mask.any() else np.zeros(unit.shape[1])
        others = total - unit * mask[:, None]
        mean = np.divide(
            others, count[:, None], out=np.zeros_like(others), where=count[:, None] > 0
        )
        return np.einsum("ij,ij->i", unit, mean)

    return closeness(kept) - closeness(dropped)


def feature_matrix(
    jobs: Sequence[Mapping[str, Any]],
    content: np.ndarray,
    reasons: Sequence[Sequence[str]],
    restricted: Sequence[bool],
    n_skills: int,
    kept_ids: set[int],
    dropped_ids: set[int],
    now: datetime | None = None,
) -> np.ndarray:
    now = now or datetime.now(UTC)
    embeddings = np.stack([job["embedding"] for job in jobs])
    ids = [job["id"] for job in jobs]
    taste = _taste(
        embeddings,
        np.array([i in kept_ids for i in ids]),
        np.array([i in dropped_ids for i in ids]),
    )
    rows = []
    for i, job in enumerate(jobs):
        posted = job.get("posted_at")
        age = min(max((now - posted).days, 0), 30) / 30 if posted else 0.5
        seniority = job.get("seniority")
        rows.append(
            [
                float(content[i]),
                min(len(reasons[i]) / max(n_skills, 1), 1.0) if n_skills else 0.0,
                float(seniority in ("intern", "fresh_graduate", "junior")),
                float(seniority == "senior"),
                float(job.get("work_mode") == "remote"),
                float(job.get("geo_eligibility") in ("id", "apac")),
                float(bool(job.get("salary_monthly_idr"))),
                age,
                float(restricted[i]),
                float(taste[i]),
            ]
        )
    return np.array(rows, dtype=np.float64)


def train(
    features: np.ndarray, jobs: Sequence[Mapping[str, Any]], labelled: dict[int, tuple[int, float]]
) -> Model | None:
    """Fits on the labelled jobs, or returns None when there are too few of either kind."""
    rows = [i for i, job in enumerate(jobs) if job["id"] in labelled]
    y = np.array([labelled[jobs[i]["id"]][0] for i in rows])
    weight = np.array([labelled[jobs[i]["id"]][1] for i in rows])
    positives, negatives = int(y.sum()), int((1 - y).sum())
    if len(rows) < MIN_LABELS or min(positives, negatives) < MIN_PER_CLASS:
        return None
    x = features[rows]
    fit = LogisticRegression(class_weight="balanced", max_iter=1000)
    fit.fit(x, y, sample_weight=weight)

    cv_auc = None
    folds = min(5, positives, negatives)
    if folds >= 2:
        splitter = StratifiedKFold(n_splits=folds, shuffle=True, random_state=0)
        scores = cross_val_predict(
            LogisticRegression(class_weight="balanced", max_iter=1000),
            x,
            y,
            cv=splitter,
            method="predict_proba",
        )[:, 1]
        cv_auc = float(roc_auc_score(y, scores))
    return Model(
        coefficients=[float(c) for c in fit.coef_[0]],
        intercept=float(fit.intercept_[0]),
        n_labels=len(rows),
        n_positive=positives,
        n_negative=negatives,
        cv_auc=cv_auc,
    )


def predict(model: Model, features: np.ndarray) -> np.ndarray:
    z = features @ np.array(model.coefficients) + model.intercept
    return 1 / (1 + np.exp(-z))


def final_scores(content: np.ndarray, learned: np.ndarray | None, n_labels: int) -> np.ndarray:
    """Blend of the content and learned scores as percentiles; content only without a model."""
    if learned is None:
        return percentile(content)
    w = blend_weight(n_labels)
    return (1 - w) * percentile(content) + w * percentile(learned)
