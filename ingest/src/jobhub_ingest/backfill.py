"""Reads requirements for rows that were stored without them."""

from typing import Protocol

from .extract import extract


class Store(Protocol):
    def unread_jobs(self) -> list[dict]: ...

    def save_requirements(self, found: list[dict]) -> None: ...


def read_unread(store: Store) -> int:
    """Only the title and the first 500 characters are left for these rows."""
    found = [
        {"id": row["id"]}
        | extract(row["title"], row["description_snippet"], seniority=row["seniority"])
        for row in store.unread_jobs()
    ]
    store.save_requirements(found)
    return len(found)
