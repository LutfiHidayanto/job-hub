import numpy as np


def cosine_scores(profile: np.ndarray, jobs: np.ndarray) -> np.ndarray:
    """Cosine similarity of each job row to the profile vector; 0 when either has no length."""
    profile_norm = float(np.linalg.norm(profile))
    job_norms = np.linalg.norm(jobs, axis=1)
    denominator = job_norms * profile_norm
    dots = jobs @ profile
    return np.divide(
        dots, denominator, out=np.zeros_like(dots, dtype=np.float64), where=denominator > 0
    )
