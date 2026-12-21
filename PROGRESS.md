# PROGRESS.md

> Single source of truth for project status and session handoff.
> **Read first** at session start. **Update last** before ending a session, `/compact`, or `/clear`.
> Write for someone with zero context. Newest info at the top of each section.

**Last updated:** 2026-12-21 · **By session:** S06 – M2 slice 1 done
**Branch:** `main` · **Last commit:** `docs: record M2 slice 1` (local; `origin/main` is still at `8e98897`) · **Tree:** clean

---

## ▶ Next up (start here)

1. **M2 slice 3, finish:** needs the user's #cpns-bumn webhook (`gh secret set DISCORD_WEBHOOK_CPNS_BUMN` + `ingest/.env`); then force one change locally for a real message, check `/health`, push, `/code-review` on slice 3 and on the whole M2 diff, mark M2 done. Also check the Apify usage page once (about $0.10 so far). Plan file: `C:\Users\lutfi\.claude2\plans\floating-doodling-meteor-of-f90546ef-f715-4234-acc3-f9cd75c2294f.md`.
2. Check the next scheduled Ingest run on Actions (first with the new sources and both Discord channels). Slice 1 is pushed and both CIs passed.
3. Open a real browser on the live site on a phone once (drag on the Board, layout, `/health`): never checked on a touch screen.

**Waiting on user:**
- Now (slice 3 task 4): create #cpns-bumn + webhook, `gh secret set DISCORD_WEBHOOK_CPNS_BUMN`, add to `ingest/.env`.
- Otherwise nothing. `DISCORD_WEBHOOK_ID_PRIVATE` is set in GitHub Secrets and in `ingest/.env`; `ingest.yml` also passes `DISCORD_WEBHOOK_DEADLINES` now. Production env vars are set on Vercel (`DATABASE_URL`, `APP_PASSWORD`, `SESSION_SECRET`, `DISCORD_WEBHOOK_DEADLINES`).

---

## Current milestone: M2 — Indonesian, LinkedIn guest & CPNS/BUMN scrapers

**Status:** slice 1 done and pushed 2026-12-21 (Glints, Kalibrr, Dealls + health). Slice 2 planned (below). Slice 3 (CPNS/BUMN) not planned yet. Each task is done when its tests + ruff / lint + typecheck pass.

1. [x] **Pipeline for local jobs:** `RawJob` gets `track`/`work_mode`; `normalize()` passes them through (onsite → `geo_eligibility="onsite"`, dedupe place = city); `Preferences.locations` + `matches()` with an alias table; local-board remote → `geo="id"`. Done when: tests for onsite in/out of Jawa, hybrid, local remote; remote tests unchanged.
2. [x] **Glints module** (`__NEXT_DATA__` `initialJobs.jobsInPage`). Done when: parser tests on a trimmed fixture; real dry run returns >0 jobs.
3. [x] **Kalibrr module** (`pageProps.jobs`, `applicationEndDate` → deadline). Same done-when.
4. [x] **Dealls module** (dehydrated `/v1/explore-job/job`). Same done-when.
5. [x] **Register + enable:** `SOURCES`, Alembic migration adding the three to `enabled_sources`, `SOURCE_NAMES` (web + `discord.py`), `REGIONS` gets `onsite`. Done when: applied on Neon, `drizzle-kit pull` clean, Private tab shows jobs. `/code-review` (migration).
6. [x] **#id-private alerts:** `alert()` routes by track; `DISCORD_WEBHOOK_ID_PRIVATE` in `ingest.yml`, skipped with a warning when unset. Done when: routing tests; one real message once the user adds the secret.
7. [x] **Failure alerts** to `DISCORD_WEBHOOK_DEADLINES` for a source that failed or found 0 after a non-zero success. Done when: unit tests; one real alert from a forced bad URL.
8. [x] **`/health` page** (last run per source + last 10 runs, behind `requireSession()`). Done when: page tests; checked in Edge against Neon.

Verified: 138 ingest + 197 web tests, ruff, lint, typecheck, build; `/code-review` on tasks 1-5 (fixed: blank locations, city-level dedupe, bad Kalibrr dates); real run on Neon: all 8 sources `success`, 117 new jobs (103 Glints, 9 Kalibrr, 5 Dealls); real #id-private and health alerts sent; `/health` checked in Edge. Both CIs passed after the push.

### Slice 2: LinkedIn guest, JobStreet, KitaLulus (closed 2026-12-21: all three deferred to M3)

Not using python-jobspy (pulls in pandas and curl_cffi browser impersonation; beyond "logged-out guest pages"). Plain httpx + selectolax.

1. [x] **Probe** (one request each, public pages only): LinkedIn search page 429, JobStreet search page 403, KitaLulus `/lowongan` 404 on `id.kitalulus.com` (the page on `www.kitalulus.com` loads its jobs in the browser, none in the HTML). All blocked for plain requests.
2. [-] **LinkedIn guest module** (not built: no 200): 3-7 s random delays, at most 3 pages per term, stop at the first 429 and record `partial`/`failed`. Done when: parser tests on a trimmed fixture; real run returns >0 jobs or fails cleanly.
3. [-] **JobStreet / KitaLulus** (not built, deferred) only if task 1 shows public listings; otherwise log "deferred to the M3 Chrome extension" in decisions.
4. [-] **Wrap up** (nothing to register): register + migration enabling the new sources (`/code-review`), `SOURCE_NAMES` (web + `discord.py`), real ingest run on Neon, update this file, plan slice 3.

### Slice 2b: real browser + Apify for LinkedIn (planned 2026-12-21; reverses the slice-2 "deferred" decision only for what works)

Apify Free plan: no card, $5 credit a month, pauses when used up. Actor `curly/linkedin-jobs-scraper` $0.50 per 1,000 results (guest pages only). Third-party Actor and LinkedIn terms are the caveats.

1. [x] **Local browser spike** (Edge, home IP, honest headless, no stealth): **JobStreet blocked** (Cloudflare "Sorry, you have been blocked", 403, even in a real browser; no workaround attempted; deferred to M3). **KitaLulus renders**: `https://www.kitalulus.com/lowongan?keyword=developer` shows 30 job cards per page; each is `a[href^="/lowongan/detail/<slug>"]` with `h3[title]` = title, first `p[title]` = company, second `p[title]` = "Kota X, Province", then education, salary ("Dapat Dinegosiasikan" or a figure) and posted date as plain text. No JSON-LD. (The site also calls its own GraphQL at gql.kitalulus.com; not used.) A keyword with no match shows recommended jobs, so the title filter must run on our side.
2. [x] **KitaLulus module** (`sources/kitalulus.py`, Playwright; optional `browser` extra, Playwright 1.66.1 installs on Python 3.15). Decided: a daily Actions job (`ingest-daily.yml`, `JOBHUB_DAILY=1`, cached Chromium); `Source.daily` keeps it out of the 6-hourly run. Migration 0004 applied on Neon. Real dry run: 50 listings, 0 errors, 12 matching. Run on Actions 2026-12-21 (manual dispatch): success, 50 found, 11 new, about 2 minutes. Locally set `JOBHUB_BROWSER_CHANNEL=msedge` to use Edge.
3. [x] **LinkedIn via Apify** (`sources/linkedin.py`, Actor `datasiphon/linkedin-jobs-scraper`, $0.002 per job, plain httpx, `APIFY_TOKEN`; Apify account is on the Free plan with a hard $5 cap). The first choice `curly/...` needs a company page (no keyword search); `datasiphon` searches by keyword + location. Daily run: 11 terms, internship/entry level, past 24 hours, at most 5 per search and 55 per run (about $0.11 worst case a day). Real dry run: 38 listings, 0 errors, 10 matching. Migration 0005 applied. **JobStreet: tried** `scrapersdelight/jobstreet-jobs-scraper` twice on the Free plan: 0 items, the Actor's own log shows HTTP 403 from JobStreet; $0 spent; no proxy tricks tried; deferred to M3.
4. [x] **Wrap up:** migrations 0004/0005 applied, `SOURCE_NAMES` updated, `/code-review` done (fixed: country-only LinkedIn locations no longer guessed remote, one failed search no longer skips the rest, salary/URL/date nits). Pushed; daily workflow run by hand on Actions: success, LinkedIn 38 found / 11 new, KitaLulus 50 found / 0 new (11 added in the earlier run). Slice 2b done.

### Slice 3: CPNS/BUMN page watcher (planned 2026-12-21, after 2b)

No portal gives a job list as data. Watch a few public pages and alert **#cpns-bumn** when the text changes; no rows in the jobs feed.

1. [x] `0006_page_snapshots` migration + `db.py` + drizzle pull; applied on Neon (review pending).
2. [x] `watch.py` (`extract_text`, `changed_lines`, `check`, `run_watches`, `messages`; `DbStore.get_snapshot/save_snapshot`; first sight silent) with tests. Migration review (nits fixed).
3. [x] Pages in `watch.WATCHES`: SSCASN home, ASN Karier home, FHCI agenda, Bank Mandiri career, Pegadaian karir; two fetches 2 minutes apart gave identical text on all five. Re-check for false alerts after the first day.
4. [~] Wired into the regular `jobhub-ingest` run (done, 5 snapshots stored on Neon, 5 `watch-*` runs `success`); still needs the user's #cpns-bumn webhook for real alerts. Was: Wire into `jobhub-ingest`: a `scrape_runs` row per page (`watch-<name>`), alert to `DISCORD_WEBHOOK_CPNS_BUMN`, `ingest.yml`. User creates the channel and secret.
5. [ ] Real run on Neon, forced change for a real message, `/health`, `/code-review` on the slice and the whole M2 diff, mark M2 done.

**Goal:** the Indonesian private boards, LinkedIn guest pages and CPNS/BUMN portals feed the same deduplicated list, with a scraper health view and failure alerts. Spec: `docs/prd.md` §3 and §6.

---

## Milestone roadmap

**Project goal:** one deduplicated feed of IT jobs from Indonesian private boards, global/APAC remote boards and CPNS/BUMN portals, with application tracking, document readiness and Discord alerts, for a single user at $0.

| # | Milestone | Status | Notes |
|---|---|---|---|
| M1 | Core web app, tracker & remote feeds | ✅ done 2026-12-21, live | Feed, Kanban, settings, document checklist, Quick Add by URL; 5 remote sources; dedupe, IDR conversion, Discord |
| M2 | Indonesian, LinkedIn guest & CPNS/BUMN scrapers | 🔨 slice 1 done (Glints, Kalibrr, Dealls, health); slices 2-3 to plan | Scraper health dashboard + failure alerts |
| M3 | Chrome extension | ⏳ planned | 1-click clipper, form autofill with human review |
| M4 | AI assistant & email sync | ⏳ planned | Future |

---

## Decisions log

Record decisions that a future session might otherwise re-debate. Newest first.

| Date | Decision | Why | Alternatives rejected |
|---|---|---|---|
| 2026-12-21 | (Partly reversed in slice 2b: KitaLulus via a real browser, LinkedIn via Apify. JobStreet stays deferred: blocked even in a real browser and for the Apify Actor.) LinkedIn guest, JobStreet and KitaLulus first got no scraper in M2; they go to the M3 Chrome extension (clip while logged in or browsing) | Plain requests to the public pages got 429 (LinkedIn, even from a home IP), 403 (JobStreet) and no jobs in the HTML (KitaLulus); datacenter IPs on Actions would fare worse, so a scraper would only raise failure alerts | python-jobspy (pulls in pandas and curl_cffi browser impersonation to get past blocks, beyond logged-out guest pages); Playwright against the bot walls |
| 2026-12-21 | Quick Add fetches on `GET /add?url=`, and checks the resolved address at connect time | A plain GET form needs no client code; with private addresses refused, a forged link can only fetch a public page | Fetching from a POST action; no DNS check |
| 2026-12-21 | Sign-in alerts go to the digest webhook, after the response, with time and browser but no address; one per lockout, 3 per 15 min at most | No new secret; Discord can't slow sign-in; no address in a message | A separate webhook; alerting every wrong guess |
| 2026-12-21 | Login limit is per address only (10 per 15 min), no overall cap | A shared cap lets a stranger lock the owner out | Overall cap |
| 2026-12-21 | Login uses `APP_PASSWORD` (16+ chars) and `SESSION_SECRET` (32+), 30-day cookie | A stolen cookie can't be used to guess the password; changing the password signs out everywhere | One variable as both password and signing key |
| 2026-12-20 | Stay on Postgres 18, not 19 | Neon's default; already migrated and tested; nothing needs 19 | New project on 19 |
| 2026-12-20 | Node 26 on Vercel, Frankfurter for FX rates | Newest supported; Frankfurter needs no key and returns IDR/SGD/EUR | — |
| 2026-12-20 | Monthly keepalive workflow | GitHub disables schedules after 60 days without repo activity | — |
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

- Page watcher: a changed page is stored only after its #cpns-bumn alert went out (`watch.commit`), so a missing webhook or a refused post keeps the change pending and it is reported later. A page whose text passes 100,000 characters fails loudly rather than being cut. Remote jobs from Glints, Kalibrr and Dealls share the hash bucket "remote" with the remote boards on purpose (same company + title is the same job).

- A search source (Glints, Kalibrr, Dealls, KitaLulus, LinkedIn) now skips a failed search (e.g. a 503) and keeps reading the others, then raises the first error at the end, so the run is recorded `partial`/`failed` with the cause.

- Indonesian boards (M2): Glints and Kalibrr give only the newest 30 / 15 results per search term (no pagination without their logged-in API), so the keyword list in `sources/nextdata.py` matters. Dealls is read through its public API (`api.sejutacita.id`, max 55 per page). Kalibrr hides some salaries (`salaryShown`) and uses year-ahead placeholder deadlines; both are dropped. Location-less onsite jobs never match when Settings has locations. Onsite dedupe hash is keyed by city, so the same job on two boards dedupes only when both name the same city.
- Local boards (`track != remote`): `geo_eligibility` is `onsite` for onsite/hybrid and `id` for remote; the Settings remote-regions list doesn't apply to `onsite`. Failure alerts go to the deadlines channel once when a source starts failing (not every run); the daily digest still lists failing sources.

- Feed shows the newest 200 jobs and has no pagination. `SOURCE_NAMES` is duplicated in `web/src/lib/feed.ts` and `ingest/.../discord.py`.
- Browser checks: `playwright-core` installed in a temp folder with `chromium.launch({ channel: 'msedge' })` drives the app; no browser download. Wait for the action's POST response or the database row, not a label: `getByText('Saved')` matches the "Save" + "Dismiss" buttons.
- `/board/<unknown id>` shows the not-found page with HTTP 200, because the page is already streaming.
- `Rejected` and `Ghosted` are matched by name (`CLOSED_STAGES` in `web/src/lib/preferences.ts` and `digest.py`): they can't be renamed or deleted, and new saves skip them.
- A Server Action `redirect()` to the same page scrolls to the top; use `refresh()` when the URL needn't change.
- Quick Add: Himalayas answers 403 to the fetch and We Work Remotely pages give only a title, so those need typing. `dedupeHash` in `web/src/lib/dedupe.ts` must stay identical to `normalize.py`.
- Accepted review nits: sign-in fails closed while the database is down; the login limit trusts address headers (fine on Vercel, a shared bucket elsewhere); CSP has `unsafe-inline`. Unverified: whether the monthly keepalive (`gh workflow enable`) really resets GitHub's 60-day schedule timeout; check in late February 2027 that the cron runs still happen.
- Open security items, accepted for now: the CSP allows inline scripts, GitHub Actions are pinned to tags, and the web app's database role is probably the owner (unchecked).
- Public repo: https://github.com/LutfiHidayanto/job-hub. Commits use the GitHub noreply email (history rewritten 2026-12-21, before the first push).
- The proxy does not protect Server Actions posted to `/login`: each action and data read calls `requireSession()` (`web/src/lib/session.ts`). Sign-in allows 10 attempts per address per 15 minutes (table `login_attempts`, migration 0002, applied on Neon; whatever database is deployed needs it). Sign out clears only this browser; change `APP_PASSWORD` or `SESSION_SECRET` to cancel a copied cookie.
- `uv` isn't on the Bash tool's PATH either: `$LOCALAPPDATA/Microsoft/WinGet/Packages/astral-sh.uv*/uv.exe`.
- `fnm` is not on the Bash tool's PATH; call `$LOCALAPPDATA/Microsoft/WinGet/Packages/Schniz.fnm_Microsoft.Winget.Source_8wekyb3d8bbwe/fnm.exe exec --using=26 …`.
- Claude is denied reading `.env*` files (including `web/.env.example`); the user checks and edits them.
- To smoke-test login without the real password, pass throwaway `APP_PASSWORD` / `SESSION_SECRET` inline to `next start`; they override `.env.local`.
- Keep Actions usage low: path-filtered CI, timeouts, no repeated manual runs.
- A Discord alert that fails is not re-sent (the job is already stored); the run exits non-zero.
- Neon project `job-hub` (Singapore), Postgres 18.7. Env files come from `neon env pull --file <path>`. It has AI Gateway and Functions enabled; unused, and never add a card for them.
- We Work Remotely's combined `remote-programming-jobs.rss` is stale (nothing after 2026-11-21); ingest reads the four category feeds instead.
- Remotive salaries are free text: kept in `salary_raw`, not converted to IDR.
- Listings posted more than 30 days ago are skipped (`MAX_AGE` in `filters.py`).
- `drizzle-kit pull` renders empty-array defaults as `[""]`; always pass array values explicitly on insert.
- uv and fnm were installed with winget; shells opened before the install need a restart to find them. System Node is 26 since 2026-12-21, so plain `npm` works in `web/`; `nvm` also holds 16, 18 and 20.
- `npm install` in `web/` warns that `eslint-plugin-react` wants ESLint ≤9 while the scaffold ships ESLint 10; lint runs clean.
- Job feed quirks (pagination, legal-notice rows, credit rules) are in `docs/prd.md` section 3.

---

## Session log

One entry per session, newest first. Keep each to ~5 lines; prune entries older than the current milestone into a one-line summary.

### 2026-12-21 — S06 — M2 slice 1
- **Did:** planned M2 (probed the sources), then built slice 1: local-job pipeline, Glints, Kalibrr and Dealls modules, migration 0003, #id-private alerts, failure alerts, `/health` page.
- **Verified:** see the M2 section above. `/code-review` on tasks 1-5 found a blank-locations filter bug and a few nits, all fixed.
- **Left off:** slice 1 unpushed; slice 2 (LinkedIn, JobStreet, KitaLulus) needs a plan.

### 2026-12-21 — S05 — M1 task 10
- **Did:** `/board` with drag between stages (`@dnd-kit/core` 6.3.1, drag by the card's handle), `/board/[id]` edit form, Feed / Board links.
- **Verified:** 54 web tests, lint (2 old warnings in generated `schema.ts`), typecheck, build; in Edge against Neon, a mouse drag and every edited field except applied date persisted across a reload; no console errors; test rows removed. Keyboard and touch dragging not tried.
- **Then task 11:** `/settings` for preferences and stages; `/code-review` found that a decimal salary was saved 100× too large and new saves could land in a closed stage, both fixed with two nits.
- **Verified:** 82 web tests, lint, typecheck, build; in Edge against Neon, ingest's `load_preferences()` returned the edited values; preferences and stages restored. A real ingest run was not started.
- **Then task 12:** `/documents` checklist (metadata only); `/code-review` found that a blank name hit the error screen and a mistyped year was saved, both fixed with two nits. Date inputs on `/board/[id]` got the same limits.
- **Verified:** 98 web tests, lint, typecheck, build; add, edit and delete in Edge against Neon; rows restored.
- **Then task 13:** `/add` Quick Add by URL; `/code-review` found that a name could resolve to a private address, a deadline could land a day late, and a guessed track could duplicate a job. Fixed with the nits, except fetching on GET (see decisions).
- **Verified:** 167 web tests, lint, typecheck, build; real listings in Edge against Neon; test rows removed.
- **Then hardening:** login limit, sign out, security headers; `/code-review` found that an overall attempt cap let a stranger lock the owner out, so it was removed. 178 web and 99 ingest tests; lockout checked against Neon.
- **Then alerts:** Discord message on sign-in and on lockout; `/code-review` found only nits, fixed except two accepted ones (a lockout alert can repeat under a burst of simultaneous guesses, and a second lockout within 15 minutes of the first alert sends none). 189 web tests; marker counts checked against Neon. No real Discord message sent.
- **Then deploy:** the user set up Vercel; live checks passed (redirects, headers, login limit, Discord alerts, Quick Add) and the user confirmed sign-in and the feed. Quick Add now shows eligible countries for remote listings.
- **Left off:** M1 done; M2 needs a plan.

### 2026-12-21 — S04 — M1 task 9
- **Did:** feed page with track tabs, filters, Save / Dismiss and source links.
- **Verified:** 28 web tests, lint, typecheck, build; on `next start` against Neon, Save and Dismiss persisted across a reload (test rows restored). Layout not looked at in a browser.
- **Left off:** task 10, not started.

### 2026-12-21 — S03 — M1 task 8
- **Did:** password login, signed cookie, proxy; `/code-review` found short passwords were guessable, fixed with three nits.
- **Verified:** 15 web tests, lint, typecheck, build; login smoke test on `next start`; app accepts the local login settings; web CI green.
- **Left off:** task 9, not started. Pushed up to `67cb08f`.

### 2026-12-21 — S02 — M1 task 6
- **Did:** Discord job alerts and `jobhub-digest`; `/code-review` found that one refused message dropped the later ones, fixed.
- **Verified:** tests, ruff, digest SQL on Neon (rolled back), real messages in both channels (confirmed by user).

### 2026-12-20 — S02 — M1 task 5
- **Did:** Himalayas, Jobicy, Remotive, Remote OK and WWR modules, wired into `jobhub-ingest`; feed period names (`annual`, `yearly`) now convert.
- **Then:** added the 30-day age limit; fixed staff-engineer seniority and Western Asia.
- **Verified:** 85 tests, ruff. One real run against Neon: all five `success`, 31 jobs added.
- **Left off:** task 6.

### 2026-12-20 — S01 — M1 tasks 1–4
- **Later:** Neon linked; migration run on it, `DbStore` checked in a rolled-back transaction, Drizzle types pulled (task 3 done).
- **Did:** M1 plan, toolchain, scaffold, schema + migration, ingest core; `/code-review` found 9 issues, all fixed.
- **Verified:** 62 ingest tests, ruff, web build. Migration only rendered offline, never run on a real Postgres; `DbStore` not tested against one either.
- **Left off:** task 5.

### 2026-12-20 — S00 — project setup
- **Did:** settled stack and UI, installed the lite kit, saved the PRD, filled in `CLAUDE.md` and this file.
- **Verified:** Himalayas, Jobicy (legacy endpoint), Remotive, Remote OK and We Work Remotely feeds responded. No app code or tests yet.
- **Left off:** ready to plan M1.

---

## Archive (completed milestones)

### M1 — Core web app, tracker & remote feeds (done 2026-12-21)

Live at https://job-hub-sigma-six.vercel.app. All 14 tasks done: toolchain, scaffold, schema, ingest core, five remote sources, Discord alerts, GitHub Actions, login, feed, Kanban, settings, document checklist, Quick Add by URL, Vercel deploy. Extras added at the end: sign-in limit (migration 0002), sign out, security headers, Discord sign-in alerts.

Verified: 192 web and 99 ingest tests, lint, typecheck, build, both CIs; live checks on the deployed site; `/code-review` on every risky task and on the whole M1 diff (nits only, accepted ones in the gotchas).

