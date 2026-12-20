# PROGRESS.md

> Single source of truth for project status and session handoff.
> **Read first** at session start. **Update last** before ending a session, `/compact`, or `/clear`.
> Write for someone with zero context. Newest info at the top of each section.

**Last updated:** 2026-12-20 · **By session:** S00 – project setup
**Branch:** `main` · **Last commit:** `chore: set up lite kit` · **Tree:** clean

---

## ▶ Next up (start here)

1. **Plan M1 in plan mode** (see Planning in `CLAUDE.md`), from `docs/prd.md`; done when: the plan is approved and its tasks are written under "Current milestone".
2. Install the toolchain as M1's first task: uv, Python 3.15 (through uv), Node 26 LTS through a version manager so other projects keep Node 22; done when: all three report the expected versions.

**Waiting on user:**
- Sign up for Neon and Vercel and confirm neither asks for a card (Neon says no card; Vercel is unconfirmed). If Vercel asks, look at Cloudflare.
- Create a private Discord server with `#remote-it` and `#deadlines-and-health` webhooks (needed for M1 alerts, not for starting).

**To check while planning M1:**
- Vercel supports Node 26; if not, use the newest LTS it offers.
- Newest Postgres version on Neon; use that.
- GitHub's rule on pausing scheduled workflows in inactive public repos.
- Which free exchange-rate source to use for IDR conversion.

---

## Current milestone: M1 — Core web app, tracker & remote feeds

**Goal:** A working personal web app live on $0 infrastructure, with automated remote job discovery, full manual/semi-auto tracking and Discord alerts.

**Definition of done and tasks:** not planned yet.

---

## Milestone roadmap

**Project goal:** one deduplicated feed of IT jobs from Indonesian private boards, global/APAC remote boards and CPNS/BUMN portals, with application tracking, document readiness and Discord alerts, for a single user at $0.

| # | Milestone | Status | Notes |
|---|---|---|---|
| M1 | Core web app, tracker & remote feeds | ⏳ planned | Feed, Kanban, settings, document checklist, Quick Add by URL; 5 remote sources; dedupe, IDR conversion, Discord |
| M2 | Indonesian, LinkedIn guest & CPNS/BUMN scrapers | ⏳ planned | Scraper health dashboard + failure alerts |
| M3 | Chrome extension | ⏳ planned | 1-click clipper, form autofill with human review |
| M4 | AI assistant & email sync | ⏳ planned | Future |

---

## Decisions log

Record decisions that a future session might otherwise re-debate. Newest first.

| Date | Decision | Why | Alternatives rejected |
|---|---|---|---|
| 2026-12-20 | Python for background work, Next.js for the web app, meeting only at the database | Python suits scraping and has python-jobspy; the UI and Chrome extension need JS/TS anyway; no Python server to host | FastAPI backend – extra API to host; all TypeScript – Lutfi wants Python; Go/Rust – no noticeable gain, slower to build |
| 2026-12-20 | `ingest/`: uv, httpx, selectolax, Pydantic, SQLAlchemy + Alembic + psycopg, pytest, ruff; Playwright only where a browser is needed | Plain HTTP is faster and breaks less | Playwright everywhere |
| 2026-12-20 | `web/`: Next.js, Tailwind + shadcn/ui, dnd-kit, Drizzle, Vitest; single password + signed cookie | Ready-made tables and forms; enough protection for one user | Full auth provider |
| 2026-12-20 | Alembic owns the schema; Drizzle only pulls types | One source of truth across two languages | Migrations on both sides |
| 2026-12-20 | Neon Postgres | 1 GB free, no card, wakes itself after idling | Supabase – free projects pause after about a week of low activity |
| 2026-12-20 | Vercel Hobby for web, GitHub Actions for schedules, public repo | Easiest Next.js deploy; free standard runners for public repos | Vercel cron – may be limited to once a day; private repo – limited minutes |
| 2026-12-20 | Latest stable versions, re-checked at install | Lutfi's requirement | Beta/RC releases |
| 2026-12-20 | TypeScript 6.0.x, not 7.1.2 | `eslint-config-next` 16.5.3 only supports TypeScript below 6.1 | 7.x – revisit when that limit is lifted |
| 2026-12-20 | Table feed with track tabs + separate Kanban | Fast triage without crowding the board | Split by track; one Kanban for everything |
| 2026-12-20 | We Work Remotely, Remote OK, Remotive moved to M1; RemoteFirstJobs dropped from M1 | The first three have working public feeds; no feed found for the last | Scraping them in M2 |
| 2026-12-20 | Lite kit | Single-user app, 4 milestones, UI depends on taste | Autopilot – scrapers need exploration; turbo – too heavy |

**Newest stable versions on 2026-12-20** (re-check when installing):

- **Runtimes:** Python 3.15.3, uv 0.14.0, Node.js 26.15.1 LTS
- **Web:** Next.js 16.5.3, React 19.3.1, Tailwind 4.3.5, shadcn CLI 4.24.1, @dnd-kit/core 6.3.1, drizzle-orm 0.45.4, drizzle-kit 0.31.11, @neondatabase/serverless 1.2.2, Vitest 5.1.2
- **Ingest:** httpx 0.29.0, selectolax 1.0.2, Pydantic 2.14.4, SQLAlchemy 2.1.10, Alembic 1.20.1, psycopg 3.3.10, pytest 9.2.0, ruff 0.17.8
- **M2:** Playwright 1.66.1, python-jobspy 1.5.0 (check that it and its dependencies install on Python 3.15)

---

## Gotchas & known issues

- Job feed quirks (pagination, legal-notice rows, credit rules) are in `docs/prd.md` section 3.

---

## Session log

One entry per session, newest first. Keep each to ~5 lines; prune entries older than the current milestone into a one-line summary.

### 2026-12-20 — S00 — project setup
- **Did:** settled stack and UI, installed the lite kit, saved the PRD, filled in `CLAUDE.md` and this file.
- **Verified:** Himalayas, Jobicy (legacy endpoint), Remotive, Remote OK and We Work Remotely feeds responded. No app code or tests yet.
- **Left off:** ready to plan M1.

---

## Archive (completed milestones)

None yet.
