"""Database access. Plain SQL: the schema belongs to Alembic in ingest/."""

import json
from dataclasses import dataclass
from datetime import datetime
from typing import Any, Protocol

import numpy as np
from sqlalchemy import Engine, create_engine, text


@dataclass(frozen=True)
class Scored:
    job_id: int
    score: float
    reasons: list[str]
    restriction: str | None


class Store(Protocol):
    def load_profile(self) -> tuple[list[str], str]: ...
    def load_experience(self) -> int | None: ...
    def all_jobs(self) -> list[dict[str, Any]]: ...
    def save_embeddings(self, vectors: dict[int, np.ndarray]) -> None: ...
    def save_scores(self, scored: list[Scored]) -> None: ...
    def load_events(self) -> list[dict[str, Any]]: ...
    def latest_model(self) -> tuple[datetime, int] | None: ...
    def save_model(
        self, weights: dict[str, Any], metrics: dict[str, Any], n_labels: int
    ) -> None: ...


def database_url(url: str) -> str:
    for prefix in ("postgresql://", "postgres://"):
        if url.startswith(prefix):
            return "postgresql+psycopg://" + url.removeprefix(prefix)
    return url


def make_engine(url: str) -> Engine:
    return create_engine(database_url(url), pool_pre_ping=True)


def vector_literal(vector: np.ndarray) -> str:
    return "[" + ",".join(f"{float(x):.6f}" for x in vector) + "]"


class DbStore:
    def __init__(self, engine: Engine) -> None:
        self.engine = engine

    def load_profile(self) -> tuple[list[str], str]:
        with self.engine.connect() as connection:
            row = connection.execute(
                text("SELECT match_skills, match_summary FROM search_preferences LIMIT 1")
            ).one()
        return list(row.match_skills or []), row.match_summary or ""

    def load_experience(self) -> int | None:
        with self.engine.connect() as connection:
            return connection.execute(
                text("SELECT experience_years FROM search_preferences LIMIT 1")
            ).scalar_one()

    def all_jobs(self) -> list[dict[str, Any]]:
        with self.engine.connect() as connection:
            rows = connection.execute(
                text(
                    "SELECT id, title, company, location, description_snippet, seniority, "
                    "work_mode, geo_eligibility, salary_monthly_idr, posted_at, created_at, "
                    "skills, min_years, "
                    "embedding::text AS embedding FROM jobs ORDER BY id"
                )
            ).mappings()
            jobs = []
            for row in rows:
                job = dict(row)
                raw = job["embedding"]
                job["embedding"] = np.array(json.loads(raw), dtype=np.float32) if raw else None
                jobs.append(job)
        return jobs

    def save_embeddings(self, vectors: dict[int, np.ndarray]) -> None:
        if not vectors:
            return
        params = [{"id": job_id, "e": vector_literal(v)} for job_id, v in vectors.items()]
        with self.engine.begin() as connection:
            connection.execute(
                text("UPDATE jobs SET embedding = CAST(:e AS vector) WHERE id = :id"), params
            )

    def save_scores(self, scored: list[Scored]) -> None:
        if not scored:
            return
        params = [
            {"id": s.job_id, "score": s.score, "reasons": s.reasons, "note": s.restriction}
            for s in scored
        ]
        with self.engine.begin() as connection:
            connection.execute(
                text(
                    "UPDATE jobs SET match_score = :score, match_reasons = :reasons, "
                    "restriction_note = :note WHERE id = :id"
                ),
                params,
            )

    def load_events(self) -> list[dict[str, Any]]:
        with self.engine.connect() as connection:
            rows = connection.execute(
                text("SELECT job_id, kind, detail, at FROM job_events")
            ).mappings()
            return [dict(row) for row in rows]

    def latest_model(self) -> tuple[datetime, int] | None:
        with self.engine.connect() as connection:
            row = connection.execute(
                text(
                    "SELECT trained_at, n_labels FROM ranker_models "
                    "ORDER BY trained_at DESC LIMIT 1"
                )
            ).first()
        return (row.trained_at, row.n_labels) if row else None

    def save_model(self, weights: dict[str, Any], metrics: dict[str, Any], n_labels: int) -> None:
        with self.engine.begin() as connection:
            connection.execute(
                text(
                    "INSERT INTO ranker_models (n_labels, weights, metrics) "
                    "VALUES (:n, CAST(:w AS jsonb), CAST(:m AS jsonb))"
                ),
                {"n": n_labels, "w": json.dumps(weights), "m": json.dumps(metrics)},
            )
