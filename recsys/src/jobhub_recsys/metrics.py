"""Ranking metrics. `scores` are what a ranker produced: a higher score ranks first."""

import math
from collections.abc import Sequence

from sklearn.metrics import roc_auc_score


def _top(scores: Sequence[float], k: int) -> list[int]:
    """Indexes of the k highest scores; a tie goes to the earlier index."""
    return sorted(range(len(scores)), key=lambda i: (-scores[i], i))[:k]


def ndcg_at_k(scores: Sequence[float], gains: Sequence[float], k: int) -> float | None:
    """How close the top k is to the best possible order; None when nothing is relevant."""

    def dcg(order: Sequence[int]) -> float:
        return sum(gains[job] / math.log2(rank + 2) for rank, job in enumerate(order))

    ideal = dcg(sorted(range(len(gains)), key=lambda i: -gains[i])[:k])
    if ideal == 0:
        return None
    return dcg(_top(scores, k)) / ideal


def precision_at_k(scores: Sequence[float], relevant: Sequence[int], k: int) -> float:
    top = _top(scores, k)
    return sum(relevant[job] for job in top) / len(top) if top else 0.0


def auc(scores: Sequence[float], relevant: Sequence[int]) -> float | None:
    """The chance a relevant job outranks an irrelevant one; None when only one kind exists."""
    if len(set(relevant)) < 2:
        return None
    return float(roc_auc_score(relevant, scores))
