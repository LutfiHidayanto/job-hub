"""Tells #deadlines-and-health when a source breaks, once, when it starts breaking."""

from collections.abc import Callable

from .discord import SOURCE_NAMES
from .runner import Run

# (status, jobs_found) of the run before this one, if any.
Previous = tuple[str, int]


def problems(runs: list[Run], previous: Callable[[Run], Previous | None]) -> list[str]:
    """One line per source that just failed or just came back empty.

    A source that was already failing stays quiet; the daily digest still lists it.
    """
    lines = []
    for run in runs:
        before = previous(run)
        name = SOURCE_NAMES.get(run.source, run.source)
        if run.status == "failed":
            if before is None or before[0] != "failed":
                lines.append(f"• {name} failed: {(run.error_message or 'no error recorded')[:200]}")
        elif run.jobs_found == 0 and before and before[0] != "failed" and before[1] > 0:
            lines.append(f"• {name} returned no listings (the run before found {before[1]})")
    return lines
