# PROGRESS.md

> Single source of truth for project status and session handoff.
> **Read first** at session start. **Update last** before ending a session, `/compact`, or `/clear`.
> Write for someone with zero context. Newest info at the top of each section.

**Last updated:** 2026-12-29 · **By session:** S12 – GitHub PRs #1-#10 merged into this PC
**Branch:** `main` · **Pushed:** no, only the M7 plan, merge and status commits are local · **Tree:** clean

---

## ▶ Next up (start here)

**M7: migration 0011 is done except its downgrade check (user runs, from `ingest/`: `uv run --env-file .env alembic downgrade 0010`, then `uv run --env-file .env alembic upgrade head`; only while both new tables are empty). Next: task 3, the draft worker (needs a fresh Claude sign-in for the real draft).** Older open hand checks (M8: years of experience in Settings, Feed filters, `/insights`, "Best match" order, `Ingest` duration) and the items below still wait for the user.

0. **M7 task 1:** the Claude check passed; still waiting for the user's Gmail Apps Script test (tasks 2-4 go ahead without it).

1. **User has not yet tried M5 + M6 on the live site** (https://job-hub-sigma-six.vercel.app, both are deployed). Ask for feedback on: phone layout (never checked on a real touch screen), keys `j k s d a b o z`, Apply, Today, light/dark. Also still empty: the cover-letter template and saved answers in Settings (`/settings`). Fix any UI complaints before starting M7 work.
2. **M4 task 9: docs.** Write `recsys/README.md` (architecture, features, results table, honest limits; aggregate numbers only). It needs real `jobhub-eval` numbers, which need the user's Save / Dismiss / open / Block feedback from a week or two of using the live Feed. Until then the README can be drafted with the design and a "results pending" table. Then the milestone-end `/code-review` on the whole M4 diff. Task 8 is done: `ingest.yml` now re-scores after each ingest (always, not only when new jobs arrive, since your feedback changes scores too; `continue-on-error` so a scoring failure never fails the ingest; model cached in `runner.temp/fastembed`), plus a path-filtered `ci-recsys.yml`. **User: check the first scheduled `Ingest` run in the Actions tab** (the "Score jobs for the recommender" step; note its duration).
3. **M3 hand checks left (user):** clip once on a logged-in LinkedIn job and try a LinkedIn results page (selectors unverified; if empty, tell Claude and fix `extension/src/sites.ts`), and try "Fill this form" on one real application form. Working and confirmed live by the user: site address and token, JobStreet clip, JobStreet bulk save. After the last two commits the user should rebuild (`cd extension; npm run build`), reload the extension at `edge://extensions`, and run **Save all** again on the same JobStreet search to fill the old rows' blank posted dates; off-topic rows already in the Feed need dismissing by hand (or ask Claude to delete the bulk-saved JobStreet rows that miss the keywords).
4. Look at the scheduled Actions runs once: `Ingest` (every 6 h, with the page watcher and #cpns-bumn) and `Ingest daily` (02:23 UTC, KitaLulus + LinkedIn). Check the Apify usage page (about $0.30 so far) and the page watchers for false #cpns-bumn alerts after the first day.
5. Open the live site on a phone once (drag on the Board, layout, `/health`): never checked on a touch screen.

**Waiting on user:**
- Nothing blocking. Secrets in place: GitHub (`DATABASE_URL`, `DISCORD_WEBHOOK_REMOTE_IT`, `DISCORD_WEBHOOK_ID_PRIVATE`, `DISCORD_WEBHOOK_DEADLINES`, `DISCORD_WEBHOOK_CPNS_BUMN`, `APIFY_TOKEN`); the same webhooks and `APIFY_TOKEN` in `ingest/.env`; Vercel (`DATABASE_URL`, `APP_PASSWORD`, `SESSION_SECRET`, `DISCORD_WEBHOOK_DEADLINES`, `EXTENSION_TOKEN`); the extension\'s options hold the same token and the site address (stored in the browser only).

---

## Current milestone: M7 — AI drafts and email sync

**Status:** planned and approved 2026-12-24 (plan: `~/.claude2/plans/eager-inventing-falcon-of-fa5bd5c8-*.md`). Task 1: Claude check passed 2026-12-24, Gmail check waiting on the user.

**Goal:** draft cover letters and CV suggestions with the user's Claude plan, and suggest Board moves from Gmail. $0, no API key, nothing sent to employers.

**Design:** "Draft with AI" queues a row; a worker on the user's PC (Task Scheduler: at logon and every 30 min, plus a "Draft now" shortcut; not more often, to save Neon compute hours) runs `claude -p` on the Claude Pro login and saves the draft. An hourly Apps Script in the user's Gmail posts job-like emails to `/api/email`; word rules suggest a stage and the user confirms.

**Limits:** the PC must be on and signed in; drafts share the Claude Pro limits (Anthropic's help page counts `claude -p` under the plan; no wording found about personal scripts); the sign-in expires now and then (current one ends 26-29 Dec), so show "Sign in to Claude on your PC". The CV stays in a text file on the PC, outside the repo, never in Job Hub.

**Tasks** (each ends with tests, lint, typecheck green):
1. 🔨 **Two checks before building.** (b) ✅: from a Task Scheduler timer, `claude.exe` with those flags, `--model sonnet`, a `--json-schema` and `CLAUDE_CONFIG_DIR=~/.claude2` returned valid `structured_output` in about 2 s (`pythonw`, no window). (a) waits for the user. (a) Gmail: the user runs a throwaway Apps Script with the final permissions (`gmail.readonly`, external requests, a time trigger). (b) Claude: Task Scheduler runs one `claude -p` with `--safe-mode --tools "" --strict-mcp-config --no-session-persistence --permission-prompts none --output-format json --json-schema ...`, API-key variables removed from its environment. *Done when:* the timer runs by itself and Claude returns valid JSON on the Pro login. If Gmail is blocked, ask the user again; tasks 2-4 go on.
2. 🔨 (built, reviewed, `190fd94`; applied on Neon; only the downgrade check is left: auto mode blocked it, the user runs it) **Migration 0011 (risky, `/code-review`).** `ai_drafts` (job, status queued/running/done/failed, full job text, letter, CV suggestions, error, times); `email_suggestions` (unique Gmail message id, sender, subject, date, kind, application nullable, status; **no email bodies**). *Done when:* up/down/up passes on Neon, `test_schema` covers it, `drizzle-kit pull` committed.
3. ⬜ **Draft worker** `ingest/src/jobhub_ingest/draft.py`, command `jobhub-draft`, never run on Actions. CV path from an env var; Sonnet; only facts from the CV; the listing is data, not instructions; check `is_error`, not `subtype`; on a plan limit the draft stays queued; stuck "running" rows are retried, but give up (mark `failed`) after a fixed age so one bad job can't burn quota forever or block a new draft (review of 0011; no attempts column). *Done when:* tests with a fake Claude pass (success, limit, signed out, bad output) and one real draft is saved.
4. ⬜ **Draft button** (job and application pages). Only 500 characters of a listing are stored, so fetch the full text first (`fetch-page.ts`; split the full description out of `parseJobPage`); never fetch LinkedIn; else a "Paste the full listing" box. Shows waiting/failed/ready, CV bullet rewrites, missing keywords, "Use this draft" (never replaces a saved letter without asking; don't touch `applications.updated_at`). *Done when:* action tests pass, Edge desktop and phone.
5. ⬜ **`POST /api/email` (risky, `/code-review`)** with its own `EMAIL_TOKEN`; add to the `proxy.ts` matcher exclusion. English and Indonesian rules (received, screening, assessment, interview, offer, rejected, unclear); match by company then title; several or none: the user picks; unclear and unmatched is dropped; same message twice adds nothing. *Done when:* rule and route tests pass on made-up emails.
6. ⬜ **Gmail script** `gmail/Code.gs`: hourly, searches recent job-like emails, posts only those; address and token in Script Properties. *Done when:* a real run posts a test email and a second adds nothing.
7. ⬜ **"Email updates" on Today:** Accept, Ignore, or pick another stage; Accept writes the `stage` event like `moveApplication`; never suggest a backward move; a pending row whose application was deleted (`application_id` NULL) must offer pick or ignore. *Done when:* tests pass and it works in Edge.
8. ⬜ **Finish:** real run of both flows, `/code-review` on the whole M7 diff, fix, `PROGRESS.md`.

**Milestone done when:** a phone tap becomes a reviewed letter, a real email becomes an accepted suggestion, tests green, review has no blockers.

**User steps:** authorise the Gmail test script; save the CV as a text file outside the repo and approve the scheduled task; create `EMAIL_TOKEN` in Vercel and the Gmail script; approve each push.

---

## Open milestone: M4 — Job recommender (task 9 pending)

**Status:** planned 2026-12-21, approved. Tasks 1-3 done (2026-12-21); tasks 1-8 done; task 9 (docs) waits for real evaluation numbers.

**Goal:** rank the Feed by fit with the user, and learn from their own Save/Dismiss/stage history; a portfolio piece too. $0, no API. Gmail parser and CV/cover-letter tailoring moved to M5.

**Design:** two stages. (1) Content score: cosine similarity between a job embedding and the match profile (fastembed, `paraphrase-multilingual-MiniLM-L12-v2`, 384 dims, stored in pgvector on Neon). (2) A learned ranker (logistic regression) trained on `job_events`; final score `(1-w)*content + w*learned`, `w = min(1, labels/200)`. Rules flag hidden limits ("US only", EST/PST hours). Offline evaluation reports NDCG@10, P@10 and AUC against newest-first, keyword count and content-only. Match profile (skills + short summary, no contact details) lives in Settings (Neon). New uv project `recsys/` on **Python 3.14**: onnxruntime has no 3.15 wheels and fastembed pins tokenizers below 1.0 (re-check; move to 3.15 when both support it).

**Tasks** (each ends with tests, ruff, lint, typecheck green):
1. ✅ **Migration 0007 (risky, `/code-review`).** `CREATE EXTENSION vector`; `jobs`: `embedding vector(384)`, `match_score real`, `match_reasons text[]`, `restriction_note text`; `search_preferences`: `match_skills text[]`, `match_summary text`; tables `job_events` (job FK cascade, kind `open|save|dismiss|stage`, detail, at) and `ranker_models` (trained_at, n_labels, weights jsonb, metrics jsonb); backfill save/dismiss events from `feed_status`; then `drizzle-kit pull`. *Done when:* upgrade and downgrade pass on Neon, `test_schema` covers the new columns, the pull is committed.
2. ✅ **Event logging (web).** `saveJob`/`dismissJob` write an event in the same batch; Board stage moves write `stage`; a click on an original link sends a beacon to `/api/events` (href stays the original). *Done when:* action and route tests pass and a click in Edge writes an `open` row.
3. ✅ **Match profile in Settings.** Skills list + summary box, capped length, no contact fields. *Done when:* settings tests pass and it saves in Edge.
4. ✅ **Content scoring (`recsys/`; one cosine per profile line, best wins).** `jobhub-rank` embeds jobs without an embedding (title, company, location, snippet), scores by cosine similarity to the profile, writes reasons (profile skills found in the text) and rule-based `restriction_note`. *Done when:* unit tests pass with a fake embedder, a real run scores every job on Neon, and the user has reviewed the top 10 and bottom 10.
5. ✅ **Learned ranker.** Logistic regression on events (applied/stage > saved > open > dismissed). Features: content similarity, skill overlap, seniority/location/salary fit vs Settings, source, age, restriction flag, similarity to saved minus dismissed. Retrains when the stored model is over 7 days old; weights to `ranker_models`. *Done when:* a test shows it learns a planted preference in synthetic data and a real run stores a model.
6. ✅ (code; real numbers pending) **Offline evaluation.** `jobhub-eval`: time-based split, NDCG@10, P@10, AUC for newest-first, keyword count, content-only, hybrid. *Done when:* metric functions pass hand-computed cases and a real run prints the table.
7. ✅ **Feed UI.** "Newest / Best match" sort, Strong/Maybe/Weak badge (by percentile), "why" line, restriction warning. *Done when:* web tests pass and an Edge check works.
8. ✅ **Actions.** `recsys` step after ingest in `ingest.yml` (uv and model cached), skipped when no new jobs. *Done when:* one manual run is green and its duration is noted (keep Actions minutes low).
9. **Docs.** `recsys/README.md`: architecture, features, eval table, honest limits (one user, small data); aggregate numbers only, no personal data. *Done when:* it has real numbers and the roadmap has an M5 row.

**Milestone done when:** all tasks done, tests green, `/code-review` on the whole M4 diff.

---

## Done milestone: M8 — Job requirements and Insights (built before M7)

**Status:** ✅ built 2026-12-23, `/code-review` findings fixed, pushed (plan: `~/.claude2/plans/memoized-booping-squirrel-of-25d7b4be-*.md`).

**Goal:** show each job's years of experience, fresh graduate status, category and skills, and add an Insights page. No AI, $0: source data first, then word rules (English and Indonesian). Details must be read during ingest, before the 500-character snippet cut.

**Choices:** new `/insights` page with a link from Today; "Fresh graduates OK" = the listing says so, intern/trainee job, or minimum 0 years; extras: Feed filters, skills you're missing, salary by category, better match score.

**Tasks** (each ends with tests, ruff, lint, typecheck green):
1. ✅ **Migration 0010 (risky, `/code-review`).** `jobs`: `category`, `min_years`, `max_years`, `fresh_grad`, `skills text[]` (all nullable = not stated, no array default); `search_preferences.experience_years`; `db.py`, `models.py`, `test_schema`, `drizzle-kit pull`. *Done when:* up/down/up passes on Neon, pull committed.
2. ✅ **Extractor** `ingest/src/jobhub_ingest/extract.py`, called from `normalize()` on the full text. Categories: Full-stack, Backend, Frontend, Mobile, Data, AI/ML, DevOps/Cloud, QA, IT support/Network, Security, Analyst/Product, Other. One skill list with aliases in `web/src/lib/skills.json` shared by ingest, recsys, web; office and soft skills tagged and left out of charts. *Done when:* tests in both languages pass, including "usia maksimal 30 tahun", "10 years in business", "go" as a word.
3. ✅ **Source fields** in `glints.py` (search JSON has years, skills, category; max 50 = no maximum), `kalibrr.py` (`isOpenToFreshGrads: false` = not stated; `workExperience` codes ignored), `dealls.py` (skills, `jobRoleCategorySlug`; no years). *Done when:* fixtures with the real fields pass.
4. ✅ **Fill existing jobs** (`store.py`): a job seen again gets only empty fields filled, in a separate UPDATE (never `add_new_jobs` as upsert: its return drives Discord alerts; test it). Each run also processes unread rows from title + snippet (covers Quick Add, clips); store `Other` so rows aren't reprocessed. One-off throwaway script reads Glints pages of still-blank jobs, 2 s apart. *Done when:* real Neon run done and about 30 mixed rows read and fixed. No charts before this.
5. ✅ **Match score** (`recsys/`): skills into `job_text` right after the title, `matched_skills` counts `jobs.skills`, clear embeddings on rows whose skills were filled; a job asking more years than the user has scores lower on the content side (learned weight is near 0). *Done when:* tests pass and the user saw the top 10 before and after.
6. ✅ **Feed and job page:** category, years ("1–3 years", "10+ years"), fresh grad label, skills; filters category / fresh grad / skill; years field in Settings; extend explicit `COLUMNS` in `lib/jobs.ts`. *Done when:* web tests pass, Edge at desktop and phone.
7. ✅ **`/insights`** (load the `dataviz` skill; plain HTML bars): top skills, skills you're missing (same aliases for Settings skills), jobs per category, years asked, fresh grad share, median salary by category (remote and local apart, groups under 3 hidden); filter by track and category; bars link to the Feed; every chart says "n of N state this" and that it is the filtered feed, not the market. Link in desktop nav and on Today (phone bar is full). *Done when:* query tests pass, Edge light/dark, desktop/phone.
8. ✅ **Finish:** `/code-review` on the whole M8 diff, fix, `PROGRESS.md`.

**Coverage limit:** LinkedIn, JobStreet and KitaLulus (74 of 305 jobs) give only a title, so years and skills are mostly "Not stated".
**Order:** migration on Neon before the ingest code is pushed; first fill run soon (Glints search only returns the past week).

---

## Milestone roadmap

**Project goal:** one deduplicated feed of IT jobs from Indonesian private boards, global/APAC remote boards and CPNS/BUMN portals, with application tracking, document readiness and Discord alerts, for a single user at $0.

| # | Milestone | Status | Notes |
|---|---|---|---|
| M1 | Core web app, tracker & remote feeds | ✅ done 2026-12-21, live | Feed, Kanban, settings, document checklist, Quick Add by URL; 5 remote sources; dedupe, IDR conversion, Discord |
| M2 | Indonesian, LinkedIn & CPNS/BUMN sources | ✅ done 2026-12-21 | Glints, Kalibrr, Dealls, KitaLulus (browser), LinkedIn (Apify), CPNS/BUMN page watcher, `/health`, failure alerts. JobStreet deferred to M3 | Scraper health dashboard + failure alerts |
| M3 | Chrome extension | ✅ done 2026-12-21, live | Clipper, bulk save from results pages, form autofill with human review; local scraper trigger dropped. LinkedIn parts unverified |
| M4 | Job recommender | 🔨 tasks 1-8 of 9 done | Embedding match score (pgvector), learned ranker from Save/Dismiss events, offline evaluation, Feed sort and badges; `recsys/` on Python 3.14 |
| M6 | UI refresh | ✅ done and live 2026-12-22 | Indigo accent, sticky nav with active state, one responsive Feed list with a Block menu, restyled Today, Board, job page, Settings, Login |
| M5 | Faster triage and applying | ✅ done and live 2026-12-22 | Job detail page, responsive Feed and nav, keyboard triage with undo, one-click Apply (tracks itself, prepares an email draft or opens the form), Today dashboard, apply kit (cover letter, answers) |
| M8 | Job requirements and Insights | ✅ built and pushed 2026-12-23 | Years, fresh graduate, category, skills per job; Insights page; better match score |
| M7 | AI drafts & email sync | 🔨 planned 2026-12-24 | Cover letter and CV suggestions via the Claude plan on the PC; Gmail stage suggestions via Apps Script |

---

## Decisions log

Record decisions that a future session might otherwise re-debate. Newest first.

| Date | Decision | Why | Alternatives rejected |
|---|---|---|---|
| 2026-12-24 | M7 AI: a worker on the user's PC runs `claude -p` on their Claude Pro login; no API key | The user wants automatic drafts, no key and no Groq; subscriptions don't cover API calls from the website | Groq free key, Gemini free API (may train on the CV), paid API (breaks $0), copy-a-prompt (manual) |
| 2026-12-24 | M7 email: Apps Script posts job-like mail to Job Hub; word rules; the user confirms each move; no email bodies stored | No Gmail password anywhere; a misread email must not move a card | App password + IMAP (opens the whole mailbox); AI classification; auto-move |
| 2026-12-23 | M8 (job requirements, Insights) goes before M7; details come from source data and word rules, not AI | The user asked for it first; $0 and no key; Glints already sends years, category and skills | LLM extraction; detail-page fetches in every run |
| 2026-12-21 | M5 "one click applied" means: one click marks the job Applied and prepares everything (an email draft with the cover letter, or the listing page plus the extension's autofill); the user attaches the CV and presses Send / Submit | The rule against storing or uploading documents means the app can't attach a CV, an unreviewed email or form can go to a real employer wrong, and sites forbid auto-submit; the user chose the prepared-draft options | Fully automatic send from Gmail; auto-submitting forms |
| 2026-12-21 | M4 is a recommender (embeddings + learned ranker + offline eval), not an LLM assistant; Gmail parser and CV tailoring move to M5; `recsys/` is its own uv project on Python 3.14; match profile (skills, summary, no contact details) lives in Settings on Neon | The user wants a recommender for their portfolio and no free LLM API exists without a card; onnxruntime has no 3.15 wheels and fastembed needs tokenizers below 1.0; ingest on Actions must read the profile | Free-tier LLM API; fine-tuning BERT now (too few labels); profile synced from the extension; fastembed inside `ingest/` on 3.15 |
| 2026-12-21 | Bulk save filters titles by the Settings include/exclude keywords (the `filters.py` word rule) and a repeat only fills a blank posted date | A results page lists everything (Accounting Manager, Quantity Surveyor) so it needs the same title filter as the scrapers; refilling dates must never touch status or details | Saving everything and dismissing by hand; overwriting existing rows on repeat |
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

- Place, pay and date filters (2026-12-23): the city is not stored. `web/src/lib/cities.ts` maps location words to a city (districts and English names grouped) and both the Feed SQL and Insights use it; a new town needs a line there. "New jobs per week" mostly shows when collecting started (20 Dec) until a few weeks pass. On a phone the Feed filters take almost a full screen; folding source, region and level into "More filters" was not asked for yet.

- Job requirements (M8): `ingest/.../extract.py` holds the word rules; `web/src/lib/skills.json` is the one skill list (ingest, recsys and web read it). `category IS NULL` means "row not read yet" (`backfill.read_unread`, every ingest run). A live listing's years and fresh-graduate answer override the stored guess; its silence changes nothing. `fill_requirements` must stay an UPDATE: `add_new_jobs`'s return value is what Discord announces. After changing extraction rules, stored rows are not re-read by themselves: null the columns of text-only sources and re-read (Glints and Dealls state their own). Glints search returns only the past week; older rows were filled once from their listing pages. LinkedIn, JobStreet and KitaLulus give titles only. New categories must be added in both `extract.py` and `CATEGORIES` in `web/src/lib/feed.ts`.

- UI system (M6): tokens in `web/src/app/globals.css` (indigo `--primary`, tinted background); shared pieces `PageShell` (wraps `Nav` in Suspense because `usePathname` needs it), `Pill`, `Alert`, `Card`, `OverflowMenu` in `web/src/components/`. Pure date helpers live in `web/src/lib/dates.ts` (client-safe; `today.ts` re-exports them): a client component must never import `today.ts` (it pulls `next/headers`). The Feed is one `<ul>` for all widths; Block lives in a native `<details>` menu and keeps `data-act="block"` so the `b` key works when it is closed. Inline text links (the "via Source" link) are exempt from the 44px rule (they have 28px); the title link and buttons are 44px on phones. Browser check scripts are in the session scratchpad only (`shots2.mjs`, `check.mjs`, `keys.mjs`, `undo.mjs`, `blk.mjs`); recreate them from the recipe in the M5 Apply note if needed.

- Apply kit (M5 task 6, migration 0009): `jobs.apply_email` (typed on the job page, else the first email found in the description snippet), `applications.cover_letter`, `search_preferences.cover_letter_template` (`{company}`, `{title}`, `{skills}`), table `answers`. The job page's "Email application" button opens a Gmail compose link (and a mail-app link) with To, subject and body from the saved cover letter or the filled template, then marks the job Applied; links are cut to 1900 characters (`draftLinks`, `web/src/lib/cover-letter.ts`). The app sends nothing and attaches nothing. Template and answers are personal text stored in the database only. Real Neon run done with a throwaway job; the user's template and answers were put back to empty.

- Today (`/today`, `web/src/lib/today.ts`): one query per section, limit 10; dates are Jakarta calendar days (`todayJakarta`, `addDays`). "Saved, not applied" and "Deadlines" read `applications`; "New strong matches" reads `jobs` (feed_status new, match_score >= `STRONG_MATCH`, created in the last 7 days) and drops blocked companies in code. Phone bottom nav now has 6 links (Today first).

- Apply (M5 task 4): `applyToJob` (web/src/app/actions.ts) plans in `web/src/lib/apply.ts` (`planApply`, pure) and never moves an application that is already at or past the Applied stage. The ApplyButton opens the listing tab inside the click (popup blockers) before the server call. `undoApply` only acts while the application is still in the stage Apply chose, and its token comes from the browser so `checkPrevious` validates it. Keys: `j k s d a b o z Enter ?`. Undo of save/dismiss/apply keeps one toast, so only the latest action can be undone.

- UI (M5): below `md` the Feed is a card list and a fixed bottom nav (5 links, no Health) replaces the header links; `layout.tsx` pads the body `pb-16 md:pb-0` for it. Shared pieces are in `web/src/components/` (`job-bits.tsx`, `match-badge.tsx`, `job-link.tsx` which beacons `open` events, `theme-toggle.tsx`). Phone touch targets are 44px (`min-h-11`); checked in Edge at 390x844 with no sideways scroll on Feed, Board, Settings, Add, Documents and a job page. Dark mode: `html.dark` class from `THEME_SCRIPT` (inline in `<head>`, `web/src/lib/theme.ts`, allowed by the CSP's `unsafe-inline`), cycle System, Light, Dark in the header, stored in `localStorage` key `theme`. Browser check recipe: `playwright-core` in a temp folder, `channel: "msedge"`, a cookie signed by `createSession()` with throwaway `APP_PASSWORD`/`SESSION_SECRET`, `next start -p <port>`; kill the server afterwards.

- Blocked companies (2026-12-21): `search_preferences.blocked_companies` (migration 0008, seeded pialang, sekuritas, berjangka, broker, brokerage, forex). An entry matches a company name when every word of it is a whole word in the name; the rule lives in two places that must stay in step: `ingest/.../filters.py` `is_blocked_company` (skips the Discord alert; the job is still stored) and `web/src/lib/blocked.ts` (tag, last under Best match; read at request time, no per-job flag). The Feed's Block button appends the company name (`web/src/lib/block.ts`); Unblock removes every matching entry, so it also removes a seed word like "sekuritas". Downgrade then upgrade of 0008 re-seeds the list. Seed words are broad (a real company named "... Broker" gets the warning; it is only a warning). Blocking is not yet a ranker label.

- `match_score` is now the final blended rank score as a 0-1 percentile across all jobs (content only until a model trains), not the raw cosine; every run rescores all jobs, so one job's score shifts when others are added. Models are stored in `ranker_models` only when the label count changes or the last one is 7+ days old. sklearn 1.10 deprecates `C` (use alpha): the ranker leaves it at the default.

- `recsys/` (M4): own uv project on Python 3.14 (`uv sync`, `uv run pytest`, `uv run ruff check .`, `uv run --env-file ../ingest/.env jobhub-rank`). `rank.run` takes a store and an embedder, so tests use `tests/fakes.py` (hashed bag of words) and an in-memory store. The real model (fastembed, 384 dims) was smoke-tested on sample sentences: a Django job vs a Python/Django profile 0.77, a Go backend job 0.36, accounting 0.03. It reads the profile from `search_preferences`, embeds jobs without an embedding, rescores every job each run, and writes `match_score`, `match_reasons`, `restriction_note`. An empty profile scores nothing.

- M4: migration 0007 is applied on Neon (pgvector 0.8.7). Its backfill made events only from the current `feed_status` (one `save`, stamped with the job's `created_at`); real events come from the web app since task 2, so the learned ranker has almost no labels yet and the hybrid weight `w` starts near 0. `web/src/lib/jobs.ts` `listJobs` does `select()` of every job column, which now includes the 384-number `embedding`: select explicit columns in task 7. Feed dismiss and Board moves write their event with `db.execute(sql…)` inside `db.batch` (works on neon-http; checked on Neon). `job_events` has no `applied` kind: "applied" is a `stage` event whose detail is the stage name. Review nits accepted: no HNSW index on `jobs.embedding` and none on `ranker_models.trained_at` (tiny tables); dropping 0007 leaves the `vector` extension installed.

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
- `uv` is on the Bash tool's PATH now (`uv run --env-file .env python script.py` in `ingest/` reaches Neon, handy for cleaning test rows); if a shell can't find it: `$LOCALAPPDATA/Microsoft/WinGet/Packages/astral-sh.uv_Microsoft.Winget.Source_8wekyb3d8bbwe/uv.exe`.
- Git Bash paths like `/d/projects/...` don't work inside Python run from Bash on Windows: pass `D:/projects/...` to `open()`.
- The harness may remind Claude to end commits with a `Claude-Session:` trailer; `CLAUDE.md` says no AI attribution, and the auto-mode check blocks a commit that has the trailer. Commit without it.
- Pushes: the user approves each `git push` (asked in chat each time); CI and the Vercel deploy follow, and `curl -X POST <site>/api/clip` answering 401 shows the new deploy is live.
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

### 2026-12-29 — S12 — merged the GitHub PRs into this PC
- **Did:** the user had merged PRs #1-#10 (fixes to sources, digest, tracker, duplicates, Feed, recommender, extension; reposts shown as new again) on GitHub; merged `origin/main` locally, no conflicts.
- **Verified:** 367 ingest, 56 recsys, 463 web and 104 extension tests, ruff, typecheck, extension build; lint has 2 unused-variable warnings. No review of the PRs done in this session.
- **Left off:** M7 task 1 still waits for the Gmail test. Reload the rebuilt extension at `edge://extensions`.

### 2026-12-23 — S10 — M8 (job requirements and Insights), planned, built and reviewed
- **Did:** the user asked for years, fresh graduate, category and skills per job plus statistics, before M7. Migration 0010, extractor, source fields, fill of the 305 stored jobs (Glints years for 167 of 171), recommender uses skills and years, Feed filters, job page, Settings years field, `/insights`, a fix for Settings stage rows overflowing on phones.
- **Verified:** ingest, recsys and web tests, ruff, lint, typecheck, build; real Neon runs; Edge desktop and phone, light and dark; totals compared with SQL. `/code-review` of the whole diff: nine important findings fixed with tests; the CI nit fixed (user approved).
- **Last checks:** a real `jobhub-ingest` from this PC added 2 jobs (only those alerted), 212 s. It showed the detail update cost one round trip per listing; now one statement per source (555 listings in 0.16 s, checked on Neon).
- **Left off:** pushed; the user still has to judge the new "Best match" top 10 (mobile and React jobs fell, data and AI rose).

### 2026-12-22 — S09b — M6 (UI refresh), built, reviewed and pushed
- **Did:** the user found the UI ugly, so the advisor (Opus) reviewed screenshots and the plan was shell and tokens, Feed, a taste checkpoint, then the rest. New tokens (indigo), sticky nav, `PageShell`/`Pill`/`Alert`/`Card`, Feed as one responsive list with a Block menu, restyled Today (tiles), Board (urgency chips), job page, Settings, Documents, Add, Health, Login. Also pushed M5 earlier in this session (`39c0d97..2d1df4a`).
- **Verified:** 390 web tests, lint, typecheck, build; Edge at 1360x860 and 390x844 in light and dark on real data (no sideways scroll, no touch target under 44px, keys, undo, Block menu); the user answered the checkpoint (indigo, comfortable, restyle the rest). `/code-review` of the whole M6 diff: nits only, the useful ones fixed.
- **Left off:** M5 and M6 are pushed and live (CI web green); the user has not yet looked at the live site. Dead `large` prop on `SaveDismiss`/`ApplyButton` is a harmless leftover. Next: plan M7.

### 2026-12-22 — S09 — M5 (faster triage and applying), built, reviewed and pushed
- **Did:** job page `/jobs/[id]`; cards and a bottom nav on phones; System/Light/Dark theme; keys `j k s d a b o z Enter ?` with Undo; Apply (opens the listing, marks Applied, CV version, undo, CPNS document warning); `/today`; apply kit (migration 0009: `jobs.apply_email`, `applications.cover_letter`, `search_preferences.cover_letter_template`, `answers`) with Gmail/mailto drafts, template and saved answers; Feed empty state and focus rings. The email draft moved from task 4 to task 6 (it needs the migration).
- **Verified:** 386 web and 190 ingest tests, lint, typecheck, build; Edge at 390x844 and 1280x800 (light and dark) on real data with throwaway rows that were deleted (apply/undo, keys, Today sections, template, answers, drafts); migration 0009 up/down/up on Neon. `/code-review` after tasks 3, 4, 6 (migration and web) and on the whole M5 diff; every important finding fixed, a few nits left (extra round trip on the Board card, one undo at a time).
- **Left off:** nothing pushed (15 local commits); the user has not used M5 for real yet and has not written a cover-letter template or saved answers; M4 task 9 (README with real numbers) still waits for feedback data.

### 2026-12-21 — S07 — M3 (Chrome extension), planned, built, reviewed and live
- **Did:** planned M3 (token auth, profile only in the browser, bulk save to the Feed); `/api/clip` and `/api/clip/bulk`; `extension/` with clip, bulk save, Master IT Profile and autofill; then fixes from the user's real use: JobStreet split-view address, posted date from "N hari yang lalu", Private track default, bulk keyword filter, repeat bulk fills blank dates. Pushed up to `acd4221`.
- **Verified:** 253 web + 75 extension tests, lint, typecheck, build, CI; Edge runs against `next start` and Neon (test rows deleted); JobStreet on real pages; the user confirmed clip and bulk save live. `/code-review` on tasks 1 and 6 and the whole M3 diff (nits fixed or accepted in the gotchas). LinkedIn selectors and a real application form are not tried.
- **Left off:** M4 needs a plan (and a $0 model decision); the user's LinkedIn and autofill hand checks are open.

*Sessions S00–S06 (M1 and M2) are summarised in the Archive below.*

---

## Archive (completed milestones)

### M6 — UI refresh (elegant, professional, easy to understand)

**Status:** ✅ done 2026-12-22, pushed (`2d1df4a..33c0a15`), CI web green (plan: `~/.claude2/plans/piped-wandering-lemur-of-0c5ddc8a-*.md`). The user said the UI is "kinda ugly"; the advisor (Opus) recommended shell and tokens first, Feed next, then a taste check. Behaviour must not change; keep the `data-act`/`data-job-row`/`data-job-id` hooks that `FeedKeys` uses; every job keeps its source name and original link.

**Tasks:**
1. ✅ **Shell and tokens.** `globals.css` (tinted background, indigo accent, soft semantic tints, light and dark), `PageShell`/`Pill`/`Alert`/`Card`, sticky `Nav` with active state (pure `isActive`, tested), Health link moves to Settings, every page uses `PageShell`. *Done when:* pages centered, light and dark fine, no sideways scroll at 390px.
2. ✅ **Feed.** One toolbar; rows = title + meta line + salary + soft match pill; Apply is the accent button, Save/Dismiss quiet, Block company in a `<details>` menu (its `data-act="block"` stays in the DOM). *Done when:* keys and undo scripts still pass, touch targets still 44px.
3. ✅ **Taste checkpoint** (indigo, comfortable). Screenshots to the user (`SendUserFile`), `AskUserQuestion` on accent colour and density; adjust tokens.
4. ✅ **Other pages.** Today (count tiles, one "All clear"), Board (muted columns, human dates, urgency chip), job page (header card, alerts, facts grid), Settings (section cards), Documents, Add, Health, Login.
5. ✅ **Verify, review, handoff.** Tests, lint, typecheck, build, Edge at desktop and phone in light and dark, `/code-review` on the diff, `PROGRESS.md`; push only when the user says.

### M5 — Faster triage and applying

**Status:** ✅ done 2026-12-22, pushed (`39c0d97..2d1df4a`), CI green; built (tasks 1-7 plus a System/Light/Dark theme toggle the user asked for); milestone-end `/code-review` done, findings fixed. Waiting for the user to push and try it. Plan file: `~/.claude2/plans/piped-wandering-lemur-of-0c5ddc8a-*.md`.

**Goal:** scan the Feed more easily, triage faster, use the app on a phone, and apply with less effort. Out of scope: auto-submitting applications, a new design system, email sync (now M6). Keep `/` as the Feed; add `/today` first in the nav and `/jobs/[id]`. One responsive layout (cards below `md`, table above), shared pieces for Save/Dismiss/Block/Apply. Every job still shows its source and links to the original.

**Tasks** (each ends with tests, lint, typecheck green):
1. ✅ **Job detail page `/jobs/[id]`.** Everything known about a job, the stored description snippet, match badge and "Matches:" skills, restriction and blocked warnings, actions (Save, Dismiss, Block, Apply). Feed titles link to it; the source link still goes to the original. `getJob` in `web/src/lib/jobs.ts` (explicit columns, no embedding). *Done when:* tests (session, bad id, not found) pass and it renders a real job in Edge.
2. ✅ **Responsive Feed and nav.** Shared `JobActions`, `JobMeta`, `MatchBadge` extracted from `web/src/app/page.tsx`; cards below `md`, table above; sticky bottom nav on mobile; 44px touch targets. *Done when:* Edge at 390x844 shows no horizontal scroll on Feed, Board and Settings and every action is tappable (screenshots checked).
3. ✅ **Fast triage.** Desktop keys `j`/`k`, `s`, `d`, `b`, `o`, Enter, `?`; an Undo toast after Save and Dismiss (`undoSave`, `undoDismiss` restore `new` and delete the matching event). *Done when:* action tests pass and the keys work in Edge.
4. ✅ **Apply button that tracks itself (built without the email draft, which moved to task 6 because it needs `jobs.apply_email` and the cover-letter template from migration 0009; decided 2026-12-21: one click prepares everything, the user presses Send / Submit).** `applyToJob(jobId)`: saves if needed, moves to the stage named "Applied" (fallback: second open stage), sets `applied_at` to today (Jakarta) if empty, writes events, returns the previous values. The client opens the listing in a new tab and shows "Marked Applied. Undo" and a CV-version field with suggestions. **Form jobs:** open the page, the extension autofills, the user submits (nothing is auto-submitted). **Email jobs:** when the job has an application email (`jobs.apply_email`, found in the description or typed on the detail page), the button opens a prepared draft (To, subject, body from the cover-letter template) in Gmail compose or the mail app; the user attaches the CV and presses Send (the app stores or attaches no document and sends no mail). **CPNS/BUMN jobs:** before applying, list the checklist documents that are not Ready or are expired. *Done when:* SQL tests (no duplicate application, never a closed stage, undo restores) and draft-link tests (encoding, length limit, template fill) pass, and one real run on Neon with a throwaway job passes.
5. ✅ **Today dashboard `/today`.** Deadlines in 7 days, next actions due, saved but not applied, new Strong matches in the last 7 days (not blocked or dismissed), applied 14+ days ago with no change. `web/src/lib/today.ts`, one query per section, limit 10. *Done when:* query tests pass and the page shows real data in Edge.
6. ✅ **Apply kit (risky: migration, `/code-review`), now including the email draft** (Gmail compose and `mailto:` link with To, subject and cover-letter body; length-limited; nothing is sent by the app). Migration 0009: `jobs.apply_email`, `applications.cover_letter`, `search_preferences.cover_letter_template`, table `answers` (question, answer). Application page: cover-letter box with "Fill from template" (`{company}`, `{title}`) and Copy, matched skills, CPNS/BUMN document status, answer bank with Copy. Template in Settings; then `drizzle-kit pull`. *Done when:* up/down/up passes on Neon, the template function is tested, copy works in Edge.
7. ✅ **Polish and handoff.** Empty and loading states, focus styles, dark-mode pass; `PROGRESS.md`; milestone-end `/code-review`. *Done when:* no open blockers and an Edge walk-through at desktop and phone sizes is clean.

**Milestone done when:** all tasks done, tests green, `/code-review` on the whole M5 diff.

### M1 — Core web app, tracker & remote feeds (done 2026-12-21)

Live at https://job-hub-sigma-six.vercel.app. All 14 tasks done: toolchain, scaffold, schema, ingest core, five remote sources, Discord alerts, GitHub Actions, login, feed, Kanban, settings, document checklist, Quick Add by URL, Vercel deploy. Extras added at the end: sign-in limit (migration 0002), sign out, security headers, Discord sign-in alerts.

Verified: 192 web and 99 ingest tests, lint, typecheck, build, both CIs; live checks on the deployed site; `/code-review` on every risky task and on the whole M1 diff (nits only, accepted ones in the gotchas).

### M2 — Indonesian, LinkedIn & CPNS/BUMN sources (done 2026-12-21)

Glints, Kalibrr and Dealls (plain HTTP / JSON), KitaLulus (Playwright, daily Actions job, cached Chromium), LinkedIn (Apify Actor `datasiphon/linkedin-jobs-scraper`, Free plan, capped at 55 results a day), CPNS/BUMN page watcher (five public pages, alerts to #cpns-bumn, snapshots in `page_snapshots`), `/health` page, failure alerts to the health channel, #id-private alerts. Local (onsite/hybrid) jobs flow through the pipeline with a location filter. Migrations 0003-0006. JobStreet is blocked by Cloudflare (browser) and returns 403 to the Apify Actor: left for the M3 extension. LinkedIn guest pages and python-jobspy were not used.

Verified: 179 ingest and 199 web tests, ruff, lint, typecheck, build; real runs on Neon and on Actions (regular and daily); real alerts in #id-private, the health channel and #cpns-bumn; `/health` in Edge; `/code-review` on slice 1, slice 2b, the migrations and the whole M2 diff (all findings fixed except accepted nits in the gotchas).

### Sessions S00–S06 (M1 and M2), summarised

S00 setup and lite kit; S01–S05 the web app and ingest core (tasks 1–13: toolchain, schema, five remote sources, Discord, login, feed, Kanban, settings, documents, Quick Add, deploy, login hardening); S06 M2 end to end (Glints, Kalibrr, Dealls, KitaLulus, LinkedIn via Apify, CPNS/BUMN watcher, `/health`) and the Kalibrr fix. Details are in git history and the milestone entries here.

### M3 — Chrome extension (done 2026-12-21)

`extension/` (Manifest V3, esbuild, Vitest; loaded unpacked in Chrome/Edge 126+): popup clips the open job (JSON-LD/meta through the web app's own `parseJobPage`, plus JobStreet and LinkedIn readers) to `POST /api/clip`; "Save all on this page" sends results-page cards to `POST /api/clip/bulk` (Feed, `new`); a Master IT Profile in `chrome.storage.local` with JSON export/import feeds an autofill that never submits. Both routes are guarded by `EXTENSION_TOKEN` (Bearer, 32+ chars). Shared `lib/save-job.ts`, `lib/save-bulk.ts`, `lib/place.ts`.

After the milestone: bulk save filters titles by the Settings keywords, reads posted dates from cards, and a repeat fills blank posted dates; a clip from a JobStreet split view saves the job's own address.

Verified: 246 web and 60 extension tests (253 and 75 at the end of the session), lint, typecheck, build; in Edge against `next start` and Neon (clip, repeat clip, bulk, profile, autofill without submit; test rows deleted); JobStreet selectors on real public pages; `/code-review` on tasks 1 and 6 and on the whole M3 diff (nits fixed or accepted above). Not verified: LinkedIn selectors, the live site, the real permission prompt.
