# PROGRESS.md

> Single source of truth for project status and session handoff.
> **Read first** at session start. **Update last** before ending a session, `/compact`, or `/clear`.
> Write for someone with zero context. Newest info at the top of each section.

**Last updated:** 2026-12-21 · **By session:** S06 – M2 done, Kalibrr fixed
**Branch:** `main` · **Last commit:** `97c80e0 docs: record the Kalibrr fix on Actions` (local; `origin/main` is at `2fa81ce`, only this docs commit is unpushed) · **Tree:** clean

---

## ▶ Next up (start here)

1. **M3 hand checks (user):** add `EXTENSION_TOKEN` (32+ random chars) on Vercel and redeploy; `cd extension; npm install; npm run build`; load `extension/dist` unpacked in Edge (`edge://extensions`, Developer mode), open its options, enter the site address and token (accept the permission prompt); clip once on a logged-in LinkedIn job and once on JobStreet; try Fill on a real application form. If LinkedIn comes out empty, fix the selectors in `extension/src/sites.ts`. Then plan M4 in plan mode (AI assistant and email sync, `docs/prd.md` section 6) or decide the project is done.
2. Push `main` when the user asks (local commits since `97c80e0` include the `/api/clip` route), then look at the scheduled Actions runs once: `Ingest` (every 6 h, now with the page watcher and #cpns-bumn) and `Ingest daily` (02:23 UTC, KitaLulus + LinkedIn). Check the Apify usage page (about $0.30 so far) and the page watchers for false #cpns-bumn alerts after the first day.
3. Open a real browser on the live site on a phone once (drag on the Board, layout, `/health`): never checked on a touch screen.

**Waiting on user:**
- Nothing. Secrets in place: GitHub (`DATABASE_URL`, `DISCORD_WEBHOOK_REMOTE_IT`, `DISCORD_WEBHOOK_ID_PRIVATE`, `DISCORD_WEBHOOK_DEADLINES`, `DISCORD_WEBHOOK_CPNS_BUMN`, `APIFY_TOKEN`); the same webhooks and `APIFY_TOKEN` in `ingest/.env`; Vercel (`DATABASE_URL`, `APP_PASSWORD`, `SESSION_SECRET`, `DISCORD_WEBHOOK_DEADLINES`).

---

## Current milestone: M3 — Chrome extension (clipper & autofill)

**Status:** ✅ done 2026-12-21 (task 9 dropped). Hand checks by the user still open, see "Next up".

**Goal:** no more copy-pasting on logged-in sites, and faster repetitive applications. Spec: `docs/prd.md` section 6 (M3).

**Design in brief:** new `extension/` folder (Manifest V3, TypeScript, Vitest, loaded unpacked in Chrome/Edge). The popup reads the active tab (JSON-LD/meta everywhere, dedicated extractors for JobStreet and logged-in LinkedIn), shows an editable review form, and the service worker POSTs to `web/src/app/api/clip/route.ts` with `Authorization: Bearer <EXTENSION_TOKEN>`. The Master IT Profile lives only in `chrome.storage.local`. Rules: the extension reads only the DOM of the tab the user clicked (no background LinkedIn requests, no cookies); autofill never submits; fixtures are cut to the job panel and scrubbed of names/avatars/emails before commit.

**Tasks** (each with its "done when"):
1. [x] **Shared save + `/api/clip`** (risky; done 2026-12-21, 226 web tests, `/code-review` nits fixed). Move the batch insert from `web/src/app/add/actions.ts` into `lib/save-job.ts`; `parseQuickAddForm` takes a plain object too; add `jobstreet.co.id`, `linkedin.com`, Glints, Kalibrr, Dealls, KitaLulus to `BOARDS`; `extensionToken()` (32+ chars, fails closed, `sameString`); proxy matcher skips `/api/clip`. Done when route tests cover 401 (no token, wrong token, short env token), 400 on bad input, a save, and a duplicate clip saving no second row; proxy tests show the route isn't redirected; Quick Add tests still pass; `/code-review` done.
2. [x] **Extension scaffold** (done 2026-12-21: esbuild 0.28.2, vitest 5.1.2, TypeScript 6.0.x; 10 tests, lint, typecheck, build; loaded in Edge with Playwright, service worker, options and popup render; the permission prompt on Save needs a real click, not tried). Done when manifest, build, lint and Vitest are green and the unpacked extension loads in Edge with an options page that stores the Job Hub URL and token.
3. [x] **Page extraction (JSON-LD/meta)** (done 2026-12-21: `extension/src/extract.ts` collects only JSON-LD, meta and title from the page and runs the web app's own `parseJobPage` on it, imported from `web/src/lib/job-page.ts`, so a clip and Quick Add always agree; 17 tests). Done when unit tests on fixture HTML give the same drafts as `parseJobPage` for the sites Quick Add reads.
4. [x] **JobStreet + LinkedIn DOM extractors** (done 2026-12-21, `extension/src/sites.ts`; written from known markup with hand-made fixtures. JobStreet checked on real public pages in Edge (30 cards on a results page; title, company, location, description on a job page; salary not shown on that job). LinkedIn selectors still unverified: needs the user to clip once while logged in. Job addresses lose their tracking parameters). Done when tests pass on cleaned job-panel fixtures, with JSON-LD/meta as the fallback.
5. [x] **Popup review + send** (done 2026-12-21: content script reads the tab, popup form, service worker `sendClip` to `/api/clip`; 25 extension tests. Checked in Edge with Playwright against `next start` and Neon: bad token shows the refusal, a good token saves, a second clip of the same job gave one row (test row deleted). Not tried: the real permission prompt for the site on Save (needs a real click; the test used a manifest copy with localhost host access), and the live Vercel site). Done when, in Edge against a local `next start`, a clip from a public listing appears on the Board and a bad token shows a clear error.
6. [x] **Bulk save from results pages** (done 2026-12-21: `/api/clip/bulk`, `readList` in `sites.ts`, popup button; 245 web + 31 extension tests; checked in Edge against Neon: 2 added, repeat added 0, rows deleted; `/code-review` found that a card location with "(Hybrid)" would hash differently from the job page, fixed by `web/src/lib/place.ts` for both save paths. Selectors unverified on real pages). (`/api/clip/bulk`; jobs go to the Feed as "new", deduped, title/company/location/link only; reads only what's on screen). Done when tests on cleaned results-page fixtures pass, route tests cover auth, a cap of 100 per call and a repeat adding no duplicates, and a bulk clip shows in the Feed in Edge; `/code-review` once its tests pass (second token route).
7. [x] **Master IT Profile** (done 2026-12-21: `extension/src/profile.ts` + options page; 44 extension tests; in Edge a save, a refused bad link and a reload kept the values; the Export download itself was not clicked). Done when the options page edits it and export/import round-trips the JSON in a test; `*.jobhub-profile.json` is in `.gitignore`.
8. [x] **Autofill** (done 2026-12-21: `extension/src/fill.ts`, popup button "Fill this form from my profile"; matches by `autocomplete`, type, name, id, placeholder and label, English and Indonesian; skips filled, disabled, password, file, checkbox, hidden fields; 50 extension tests incl. none of submit/requestSubmit/click/keys is called; in Edge on a fixture form 10 fields filled, page not submitted. Top frame only: forms in iframes are not filled; not tried on a real application form). Done when tests on fixture forms fill fields by autocomplete, name and label, highlight them, and show `submit`, `requestSubmit` and clicks are never called.
9. [x] **Local scraper trigger: dropped 2026-12-21.** JobStreet search pages do load in a real Edge from this PC (30 cards, no bot wall, selectors verified), but "Save all on this page" already covers it with one click, so the schedule and the ingest inbox (schema change) were not worth building. Original plan:  First check whether JobStreet search pages can be read from the user's own browser. If so: extension reads the results and sends them to an inbox that ingest runs through filters, IDR, dedupe, Discord and `scrape_runs`. Done when that works, or the task is dropped with the reason in the decisions log; any schema change gets `/code-review` once its tests pass.
10. [x] **Milestone close** (done 2026-12-21: 246 web + 60 extension tests, lint, typecheck, build; `/code-review` on `4c869d4..HEAD` found nits only, fixed: Chrome 126 floor for `URL.parse`, tighter autofill patterns, bulk button hidden on single-job pages, token warning logged once, existing `title` kept). Done when all tests, lint and typecheck pass, `/code-review` ran on the whole M3 diff, and this file is updated.

**User actions (flag when reached):** add `EXTENSION_TOKEN` (32+ random chars) on Vercel and in `web/.env.local`; load the unpacked extension and paste the token; clip by hand once on logged-in LinkedIn and JobStreet. No CI for `extension/` unless the user agrees (saves Actions minutes).

---

## Milestone roadmap

**Project goal:** one deduplicated feed of IT jobs from Indonesian private boards, global/APAC remote boards and CPNS/BUMN portals, with application tracking, document readiness and Discord alerts, for a single user at $0.

| # | Milestone | Status | Notes |
|---|---|---|---|
| M1 | Core web app, tracker & remote feeds | ✅ done 2026-12-21, live | Feed, Kanban, settings, document checklist, Quick Add by URL; 5 remote sources; dedupe, IDR conversion, Discord |
| M2 | Indonesian, LinkedIn & CPNS/BUMN sources | ✅ done 2026-12-21 | Glints, Kalibrr, Dealls, KitaLulus (browser), LinkedIn (Apify), CPNS/BUMN page watcher, `/health`, failure alerts. JobStreet deferred to M3 | Scraper health dashboard + failure alerts |
| M3 | Chrome extension | ✅ done 2026-12-21 (needs hand checks) | 1-click clipper, bulk save from results pages, form autofill with human review; local scraper trigger dropped |
| M4 | AI assistant & email sync | ⏳ planned | Future |

---

## Decisions log

Record decisions that a future session might otherwise re-debate. Newest first.

| Date | Decision | Why | Alternatives rejected |
|---|---|---|---|
| 2026-12-21 | M3 task 9 (local scraper trigger) dropped | A real Edge reads JobStreet search pages fine, but the bulk-save button already turns one click into the same result; a schedule or an inbox table feeding ingest adds a migration and a browser that must stay open | Lightweight alarm that bulk-saves saved search URLs (possible later: `chrome.alarms` + the existing `/api/clip/bulk`); full inbox to ingest |
| 2026-12-21 | LinkedIn in M3: the extension may read the DOM of a LinkedIn page the user has open and clicked on (`docs/prd.md` risks: "manual browsing + extension clipping when logged in"); it never logs in, never reads cookies, never fetches LinkedIn in the background | That is the user's own browsing, not automation; CLAUDE.md's rule is about scraping and sessions | Guest pages only (cannot see logged-in listings) |
| 2026-12-21 | M3: the extension signs in with its own `EXTENSION_TOKEN` (Bearer); the Master IT Profile lives only in the extension (`chrome.storage.local`, JSON export/import); bulk save from results pages goes to the Feed as "new", not the Board; Chrome/Edge desktop, loaded unpacked | A separate token is revocable on its own and needs no cookie workarounds; personal data stays off Neon and the public repo; bulk jobs have only thin details, so they need triage first | Reusing the web session cookie; profile in the database (revisit in M4 for match scores); Chrome Web Store ($5) |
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

- Apify (LinkedIn): Free plan, hard $5 monthly cap (no overage), Actor `datasiphon/linkedin-jobs-scraper` $0.002 per job; the `curly/` Actor needs a company page and `scrapersdelight/` JobStreet gets HTTP 403. `sources/linkedin.py` caps a run at 55 results. The token is read from `APIFY_TOKEN` and never logged.
- Daily sources (`Source.daily`, KitaLulus and LinkedIn) run only with `JOBHUB_DAILY=1` (`ingest-daily.yml`); a plain `uv run jobhub-ingest` skips them. KitaLulus needs `uv run --extra browser` and Chromium (`JOBHUB_BROWSER_CHANNEL=msedge` uses the installed Edge locally).

- Kalibrr (and possibly other boards) choose the country from the visitor's IP: GitHub's servers are in the US (Kalibrr is now read on `kalibrr.id` for that reason), so check with `gh run view <id> --log` that a source finds as many listings on Actions as on the home PC.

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
- Extension clips: JobStreet shows no closing date, so the deadline stays blank there; the posted date is worked out from "Diposting N hari yang lalu" / "N days ago" (approximate, to the day). A JobStreet split view (`?jobId=`) clips as `/id/job/<id>`. JobStreet and LinkedIn clips default to the Private track.
- Bulk save (`/api/clip/bulk`) skips jobs whose title fails the Settings include/exclude keywords (same word rule as `filters.py`, `web/src/lib/keywords.ts`) and reports them as `offTopic`; other Settings (locations, seniority, salary, 30-day age) are not applied. A repeat bulk save never changes an existing job except to fill a blank posted date (reported as `updated`). Posted date comes from the card ("4 hari yang lalu" or `<time datetime>`). Verified live by the user on JobStreet before these two changes; the changes themselves are checked on real JobStreet cards (dates) and in tests (filter), not yet clicked live.
- Accepted M3 nits: a job Quick Added before 2026-12-21 with a "(Hybrid)"/"(Remote)" suffix in its location has an old hash, so clipping it again can make a second row; `/api/clip` has no rate limit on token guesses (32+ random chars); bulk save always uses the `id_private` track; autofill fills the top frame only; no CI for `extension/` (web CI does not cover it, and `extension/src/extract.ts` imports `web/src/lib/job-page.ts`, so run both test suites after changing that file).
- Extension: `cd extension; npm run build` makes `dist/`; load it unpacked at `edge://extensions` (Developer mode, Load unpacked). Playwright can load it with `--load-extension` on Edge (`channel: "msedge"`, headed, `launchPersistentContext`).
- Local end-to-end check of the extension: `EXTENSION_TOKEN=<throwaway> npx next start -p 3100` in `web/` (the rest comes from `.env.local`), a copy of `extension/dist` whose manifest also has `host_permissions: ["http://localhost/*"]`, and `popup.html?tab=<id>` so a popup opened as a page reads the listing tab. Test rows go to Neon: delete them afterwards (`uv run --env-file .env python <script>` in `ingest/`).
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

### 2026-12-21 — S06 — M2 (all slices) and the Kalibrr fix
- **Did:** M2 end to end: local-job pipeline, Glints, Kalibrr, Dealls, KitaLulus (browser, daily), LinkedIn (Apify, daily), CPNS/BUMN page watcher, `/health`, failure alerts, migrations 0003-0006. JobStreet blocked everywhere, left for M3. Then Kalibrr: GitHub's US IPs got the Philippines catalogue (3 listings); fixed by reading `kalibrr.id` (75 on Actions).
- **Verified:** 180 ingest + 199 web tests, ruff, lint, typecheck, build, both CIs; real runs on Neon and Actions; real alerts in all three channels; `/code-review` on every slice and the whole M2 diff (findings fixed).
- **Left off:** M2 done and pushed except one docs commit; M3 needs a plan.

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

### M2 — Indonesian, LinkedIn & CPNS/BUMN sources (done 2026-12-21)

Glints, Kalibrr and Dealls (plain HTTP / JSON), KitaLulus (Playwright, daily Actions job, cached Chromium), LinkedIn (Apify Actor `datasiphon/linkedin-jobs-scraper`, Free plan, capped at 55 results a day), CPNS/BUMN page watcher (five public pages, alerts to #cpns-bumn, snapshots in `page_snapshots`), `/health` page, failure alerts to the health channel, #id-private alerts. Local (onsite/hybrid) jobs flow through the pipeline with a location filter. Migrations 0003-0006. JobStreet is blocked by Cloudflare (browser) and returns 403 to the Apify Actor: left for the M3 extension. LinkedIn guest pages and python-jobspy were not used.

Verified: 179 ingest and 199 web tests, ruff, lint, typecheck, build; real runs on Neon and on Actions (regular and daily); real alerts in #id-private, the health channel and #cpns-bumn; `/health` in Edge; `/code-review` on slice 1, slice 2b, the migrations and the whole M2 diff (all findings fixed except accepted nits in the gotchas).

### M3 — Chrome extension (done 2026-12-21)

`extension/` (Manifest V3, esbuild, Vitest; loaded unpacked in Chrome/Edge 126+): popup clips the open job (JSON-LD/meta through the web app's own `parseJobPage`, plus JobStreet and LinkedIn readers) to `POST /api/clip`; "Save all on this page" sends results-page cards to `POST /api/clip/bulk` (Feed, `new`); a Master IT Profile in `chrome.storage.local` with JSON export/import feeds an autofill that never submits. Both routes are guarded by `EXTENSION_TOKEN` (Bearer, 32+ chars). Shared `lib/save-job.ts`, `lib/save-bulk.ts`, `lib/place.ts`.

Verified: 246 web and 60 extension tests, lint, typecheck, build; in Edge against `next start` and Neon (clip, repeat clip, bulk, profile, autofill without submit; test rows deleted); JobStreet selectors on real public pages; `/code-review` on tasks 1 and 6 and on the whole M3 diff (nits fixed or accepted above). Not verified: LinkedIn selectors, the live site, the real permission prompt.
