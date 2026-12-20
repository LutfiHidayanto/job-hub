---
description: Update PROGRESS.md so the next session can pick up cleanly
---

Prepare a clean session handoff:

1. Run `git status`, `git log --oneline -5`, and `git branch --show-current`.
2. Update `PROGRESS.md`:
   - Header: date/time, session label, branch, last commit, clean/dirty tree (list uncommitted files and why they're uncommitted).
   - **Next up:** the exact next action with file paths and a "done when" check. This must be specific enough that a fresh session can start without asking questions.
   - **Current milestone:** tick finished tasks (with commit hash), mark half-done ones `[~]` with where they stopped.
   - **Decisions log / Gotchas:** add anything decided or learned this session.
   - **Session log:** add one ≤5-line entry at the top. If the log covers more than the current milestone, collapse older entries into the Archive.
3. If all the milestone's tasks are done but it hasn't had its milestone review yet, run the full tests and `/code-review` on the milestone's diff first; fix blockers, re-run tests, and note the result (and any nits left) in the session log.
   If the current milestone's definition of done is fully met, move it to the Archive and mark it ✅ in the roadmap. Put the next milestone in "Current milestone" with its goal only (no tasks yet), and set "Next up" to: "Plan M<N+1> in plan mode (see Planning in CLAUDE.md)".
4. Show me the diff of PROGRESS.md. Do not commit unless I say so. Never add AI attribution if I do.

$ARGUMENTS
