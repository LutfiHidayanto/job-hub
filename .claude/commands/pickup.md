---
description: Start a session from PROGRESS.md and confirm the next step
---

Resume work from the last handoff:

1. Read `PROGRESS.md` fully, then `CLAUDE.md`.
2. Run `git status`, `git log --oneline -10`, and `git branch --show-current`. Flag any mismatch with what PROGRESS.md says (different branch, unexpected commits, uncommitted files it doesn't mention).
3. Reply with, in under 8 lines:
   - Current milestone and % of tasks done
   - The next action from "Next up"
   - Blockers or mismatches
   - Whether this needs plan mode first: **yes** if the current milestone has no task list yet, or if the next task can't be described as a one-sentence diff; otherwise no.
4. Unless something above is blocked or mismatched: if a plan is needed, enter plan mode yourself and plan it (I'll approve it); otherwise start on the next action.

$ARGUMENTS
