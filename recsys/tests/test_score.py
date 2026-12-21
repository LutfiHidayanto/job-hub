import numpy as np
import pytest
from fakes import FakeEmbedder

from jobhub_recsys.score import best_scores, cosine_scores


def test_cosine_scores_are_one_for_the_same_direction_and_zero_for_unrelated():
    profile = np.array([1.0, 0.0], dtype=np.float32)
    jobs = np.array([[2.0, 0.0], [0.0, 3.0], [1.0, 1.0]], dtype=np.float32)
    assert cosine_scores(profile, jobs) == pytest.approx([1.0, 0.0, 2**-0.5])


def test_a_zero_vector_scores_zero_not_nan():
    scores = cosine_scores(np.zeros(2, dtype=np.float32), np.ones((2, 2), dtype=np.float32))
    assert scores.tolist() == [0.0, 0.0]


def test_the_fake_embedder_ranks_a_related_job_above_an_unrelated_one():
    embedder = FakeEmbedder()
    profile, related, unrelated = embedder.embed(
        [
            "Python Django backend",
            "Backend Python engineer Django",
            "Accounting manager ledger audit",
        ]
    )
    scores = cosine_scores(profile, np.stack([related, unrelated]))
    assert scores[0] > scores[1]


def test_best_scores_take_each_job_s_closest_facet():
    facets = np.array([[1.0, 0.0], [0.0, 1.0]], dtype=np.float32)
    jobs = np.array([[1.0, 0.0], [0.0, 2.0], [1.0, 1.0]], dtype=np.float32)
    assert best_scores(facets, jobs) == pytest.approx([1.0, 1.0, 2**-0.5])
