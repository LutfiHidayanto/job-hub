from collections.abc import Mapping, Sequence
from typing import Any

import numpy as np

# Cosine similarity runs from about 0.2 to 0.8 here, so five missing years drop a job a long way
# without burying it.
_PER_MISSING_YEAR = 0.05
_MOST_YEARS = 5


def cosine_scores(profile: np.ndarray, jobs: np.ndarray) -> np.ndarray:
    """Cosine similarity of each job row to the profile vector; 0 when either has no length."""
    profile_norm = float(np.linalg.norm(profile))
    job_norms = np.linalg.norm(jobs, axis=1)
    denominator = job_norms * profile_norm
    dots = jobs @ profile
    return np.divide(
        dots, denominator, out=np.zeros_like(dots, dtype=np.float64), where=denominator > 0
    )


def best_scores(facets: np.ndarray, jobs: np.ndarray) -> np.ndarray:
    """Each job's cosine similarity to its closest facet (one row per facet)."""
    return np.max([cosine_scores(facet, jobs) for facet in facets], axis=0)


def experience_adjusted(
    content: np.ndarray, jobs: Sequence[Mapping[str, Any]], experience: int | None
) -> np.ndarray:
    """Lowers jobs that ask for more years than you have; does nothing until you say how many."""
    if experience is None:
        return content
    missing = np.array([max((job.get("min_years") or 0) - experience, 0) for job in jobs])
    return content - _PER_MISSING_YEAR * np.minimum(missing, _MOST_YEARS)
