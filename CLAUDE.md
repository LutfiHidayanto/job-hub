# CLAUDE.md (lite)

Small/medium personal project. Move fast, keep it simple, tests are the safety net.

## Project
Job Hub: a personal, single-user IT job feed + application tracker. Requirements: `docs/prd.md`. Status: `PROGRESS.md`.

- `ingest/`: Python. Fetches jobs, dedupes, converts salaries to IDR, writes to Postgres, sends Discord alerts. Runs on GitHub Actions; there is no Python server.
- `web/`: Next.js + TypeScript. Feed, Kanban tracker, settings, document checklist. Runs on Vercel.
- The two sides meet only at the Neon Postgres database.

## Commands
Run `ingest/` commands from `ingest/`, `web/` commands from `web/`. `web/` needs Node 26: prefix commands with `fnm exec --using=26` (on Windows call `npm.cmd` / `npx.cmd` there).

| | `ingest/` | `web/` |
|---|---|---|
| Install | `uv sync` | `npm install` |
| Run | `uv run jobhub-ingest` | `npm run dev` |
| Test all | `uv run pytest` | `npx vitest run` |
| Test one file | `uv run pytest path/to/test.py` | `npx vitest run path/to/file.test.ts` |
| Lint / typecheck | `uv run ruff check .` | `npm run lint` · `npm run typecheck` (after `npx next typegen` on a fresh clone) |
| Schema | `uv run --env-file .env alembic upgrade head` | `npx drizzle-kit pull` (after every migration) |

## Project rules
- **Alembic owns the schema.** Never run `drizzle-kit push`, `generate` or `migrate`; the web side only pulls.
- **Versions:** latest stable (no beta/RC), re-checked when installing. Commit lockfiles. Use an older version only when something doesn't support the newest, and log why in `PROGRESS.md`. Current exception: TypeScript stays on the latest 6.0.x.
- **LinkedIn:** logged-out guest pages only. Never automate a login or use cookies.
- **Personal documents:** metadata only. Never store or upload scans.
- **Public repo:** webhook URLs, keys and personal data stay in env vars / GitHub Secrets, never in code, fixtures or logs.
- **One module per job source.** A failing source must not stop the others, and every run is logged in `scrape_runs`.
- **Every job shows its source name and links to the original listing** (required by several feeds).
- **$0 only:** no service that needs a credit card.

## Sessions
- Start: read `PROGRESS.md`, glance at `git status` / `git log --oneline -5` (or run `/pickup`).
- End, or before `/clear`: run `/handoff`. Status lives only in `PROGRESS.md`.

## Planning (opusplan: Opus plans in plan mode, Sonnet builds)
- Project: once, rough. Goal, stack, 3–6 milestones (a line or two each) in the `PROGRESS.md` roadmap. Don't detail later milestones.
- Milestone: when one starts, plan it in plan mode: break only that milestone into tasks, each with a "done when" check. As soon as I approve the plan, write the tasks and definition of done into `PROGRESS.md` (current milestone + "Next up") before coding, so a `/clear` can't lose them. If a milestone has no task list yet, enter plan mode yourself and plan it. Don't wait for me to press Shift+Tab; I may be on my phone.
- Task: just build it. Enter plan mode yourself only if you can't describe the diff in one sentence.
- In plan mode, end with the plan for me to approve. I only approve or comment, so keep it short enough to read on a phone.
- If a plan turns out wrong mid-milestone, say so and update the tasks in `PROGRESS.md`; log real decisions in its decisions log.

## How to work
- Just build it. No approval step for normal work: edit, install, run, test, commit locally as needed.
- Build the simplest thing that works. No speculative abstractions or options.
- **Task done = tests pass** (plus lint/typecheck if set up). No review per task.
- **Milestone done = tests pass + `/code-review`** on the milestone's whole diff. Fix blockers yourself, re-run tests, then give me a short summary (what you fixed, nits left for me). Only then mark it ✅.
- **Risky change = review right away**: auth/login, payments, deleting data, DB migrations/schema, secrets or permissions. Run `/code-review` as soon as that task's tests pass, same flow as above.
- Bug fixes start with a failing test. Never weaken or skip a test to make it pass.
- Use the `test-runner` agent for long test/build output and `researcher` for web lookups; everything else happens in the main session. No parallel builders or agent teams.
- Before using any framework, SDK or library version, check which version is current and supported; don't go by memory.
- Advisor is Opus: consult it at real decision points while building (stuck on an approach, unclear design choice), not for routine steps.
- Same error twice: consult the advisor once; if still stuck, stop and tell me instead of trying another variation.

## Only stop and ask for
- Deleting files outside this repo, or anything not tracked by git.
- Touching secrets, `.env`, CI/deploy, or anything that costs money.
- `git push` (push only when I ask) and anything that rewrites history.

## Git
- No AI attribution in commits or PRs: no `Co-Authored-By: Claude`, no "Generated with Claude Code".
- Conventional commits (`feat:`, `fix:`, `refactor:`, `test:`, `docs:`, `chore:`), one logical change each.

## Gotchas
- None yet. Add anything Claude gets wrong twice.
