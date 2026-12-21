import math

import pytest

from jobhub_recsys.metrics import auc, ndcg_at_k, precision_at_k


def test_ndcg_is_one_for_the_ideal_order_and_lower_when_the_best_job_is_buried():
    gains = [3.0, 0.0, 1.0, 2.0]
    assert ndcg_at_k([4, 1, 2, 3], gains, 4) == pytest.approx(1.0)  # order: 3,2,1,0 gains
    # Scores [0, 4, 1, 3] rank the jobs with gains 0, 2, 1, 3 in that order.
    dcg = 0 + 2 / math.log2(3) + 1 / math.log2(4) + 3 / math.log2(5)
    ideal = 3 / math.log2(2) + 2 / math.log2(3) + 1 / math.log2(4)
    assert ndcg_at_k([0, 4, 1, 3], gains, 4) == pytest.approx(dcg / ideal)


def test_ndcg_only_counts_the_top_k_and_is_none_without_any_relevant_job():
    assert ndcg_at_k([3, 2, 1], [0.0, 0.0, 5.0], 2) == 0.0
    assert ndcg_at_k([3, 2, 1], [0.0, 0.0, 0.0], 3) is None


def test_precision_at_k_is_the_share_of_relevant_jobs_among_the_top_k():
    scores = [0.9, 0.8, 0.7, 0.1]
    relevant = [1, 0, 1, 1]
    assert precision_at_k(scores, relevant, 2) == 0.5
    assert precision_at_k(scores, relevant, 3) == pytest.approx(2 / 3)
    assert precision_at_k(scores, relevant, 10) == 0.75  # fewer jobs than k: use them all


def test_auc_is_the_chance_a_kept_job_outranks_a_dismissed_one():
    assert auc([0.9, 0.8, 0.2, 0.1], [1, 1, 0, 0]) == 1.0
    assert auc([0.1, 0.2, 0.8, 0.9], [1, 1, 0, 0]) == 0.0
    assert auc([0.5, 0.5], [1, 0]) == 0.5
    assert auc([0.5, 0.6], [1, 1]) is None
