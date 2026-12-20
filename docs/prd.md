# Product Requirements Document: Job Hub

**Version:** 1.1 (2026-12-20: stack and UI decided, M1/M2 sources adjusted)
**Owner:** Personal project (single user)
**Domain:** IT / software engineering jobs (Indonesia private, global/APAC remote, CPNS/ASN & BUMN)
**Budget:** $0, strictly free-tier infrastructure, no credit card
**Build approach:** AI-assisted, web app first, milestone-driven

## 1. Problem & vision

Job hunting in Indonesia as an IT candidate means juggling platforms across three very different tracks:

- **Indonesian private & tech boards:** LinkedIn, Glints, Dealls, JobStreet, KitaLulus, Kalibrr
- **Global & APAC remote boards:** Himalayas, Jobicy, We Work Remotely, Remote OK, Remotive (RemoteFirstJobs if it turns out to have a feed)
- **Government & BUMN portals:** SSCASN CPNS/PPPK, ASN Karier, FHCI Rekrutmen Bersama BUMN, standalone BUMN portals

Checking each by hand, filtering out US-only remote jobs, comparing USD/SGD/IDR pay, tracking test stages (coding tests, SKD/SKB, TKD/AKHLAK) and keeping CPNS/BUMN documents current causes massive tab fatigue.

**Vision:** a personal, automated web app that aggregates IT listings from all three tracks into one deduplicated feed, sends curated alerts to a private Discord server, tracks applications and CPNS/BUMN document readiness, and later grows a Chrome extension and an AI assistant.

## 2. Target user & default filters

Single user. No multi-tenant auth or public signup, only private single-user protection. All search criteria are editable in an in-app Settings panel.

Initial defaults:

- **Keywords:** Software Engineer, Fullstack Developer, Frontend Developer, Backend Developer, Web Developer, Mobile Developer, QA Engineer, DevOps, Data Analyst/Engineer, IT Support, IT Management Trainee / ODP IT, Pranata Komputer, Analis Sistem Informasi
- **Seniority:** Intern, Fresh Graduate, Junior
- **Locations (onsite/hybrid):** Jakarta, Jawa (Yogyakarta, Central Java, West Java, East Java, Bandung, Surabaya, Semarang)
- **Remote eligibility:** Remote (Indonesia), Remote (APAC / SEA), Remote (Global / Anywhere)
- **Salary normalization:** convert USD, EUR, SGD and annual figures to estimated monthly IDR

## 3. Data sources & ingestion

| Track | Platforms | Method | Notes |
|---|---|---|---|
| Remote (M1) | Himalayas, Jobicy, Remotive, Remote OK | Free public JSON | Filter by location restriction, timezone restriction (UTC+7 / APAC) and IT categories |
| Remote (M1) | We Work Remotely | Public RSS | Same filters |
| Indonesian private & tech (M2) | Glints, Dealls, JobStreet, KitaLulus, Kalibrr | Scheduled HTTP / Playwright scrapers | One module per site, so one broken layout never breaks the whole run |
| LinkedIn (M2) | LinkedIn Jobs | Logged-out guest endpoint (python-jobspy or guest HTML); Chrome extension fallback (M3) | Never automate logged-in sessions. Slow randomized delays (3–7s); degrade gracefully when datacenter IPs are throttled |
| Government & BUMN (M2) | SSCASN (sscasn.bkn.go.id), ASN Karier (asnkarier.bkn.go.id), FHCI BUMN (rekrutmen.fhci.or.id / fhcibumn.com), standalone portals (e.g. Telkom, Bank Mandiri, BRI, BNI, KAI) | Scheduled HTTP / Playwright change-detection monitors | Focus on batch openings, deadlines and IT formations (e.g. Pranata Komputer, ODP IT) |

Respect rate limits and cache results to avoid redundant requests.

Source notes (tested 2026-12-20):

- **Himalayas** `https://himalayas.app/jobs/api`: use `cursor` (from `nextCursor`). `offset` is deprecated. The whole feed is 120k+ jobs, so don't page through all of it; there is also `/jobs/api/search`.
- **Jobicy** `https://jobicy.com/api/jobs`: the unified endpoint its legacy API tells clients to move to. The legacy `/api/v2/remote-jobs` was the one tested. Requires credit, a direct link to the source, and apply buttons that go to the original job URL.
- **Remotive** `https://remotive.com/api/remote-jobs`: jobs are delayed 24 hours. Requires a link back and source credit. Don't resubmit its jobs to other job sites.
- **Remote OK** `https://remoteok.com/api`: the first array item is a legal notice, not a job. Requires a followable link back and source credit. No logo use.
- **We Work Remotely** `https://weworkremotely.com/categories/remote-programming-jobs.rss`: company and title share one field (`Company: Title`). The combined feed stopped updating (nothing after 2026-11-21), so ingest reads the back-end, front-end, full-stack and devops category feeds.
- **RemoteFirstJobs:** no public API or feed found. Out of M1; revisit in M2.

## 4. Functional requirements

### 4.1 Unified feed & normalization
- Pull listings on a schedule and deduplicate across boards (normalized company + title + location hash, plus `source_job_id`).
- Tag each job with track (`remote`, `id_private`, `cpns_bumn`), geo-eligibility (Global, APAC/SEA, ID Only, Onsite/Hybrid), timezone overlap vs WIB (UTC+7), hiring type (Local PKWT/PKWTT, EOR, Contractor, ASN/CPNS, BUMN) and normalized monthly IDR salary.
- Quick triage: Save to Tracker, Dismiss/Hide, Open Original Apply Link.
- Show the source name with a link back on every job.

### 4.2 Application tracker
- Stages: Saved → Applied → Seleksi Administrasi / Screening → Assessment / Coding Test / SKD / TKD → Interview (HR / User / Tech) → Offer / Rejected / Ghosted. Customizable.
- Store CV version label, application date, hard deadline, next action date, and stage notes (test links, interview prep).

### 4.3 CPNS & BUMN document checklist
- KTP, KK, Ijazah, Transkrip Nilai, Sertifikat Akreditasi Kampus/Prodi, SKCK, Pas Foto (red/blue background), Surat Lamaran, Surat Pernyataan, e-Meterai readiness, TOEFL/English certificate (if applicable).
- Track status (Missing, Needs Update, Ready), expiry date (e.g. SKCK, health certificate, TOEFL) and a local folder path note.
- **Security rule:** metadata only. Never upload scans of KTP, ijazah or other personal documents.

### 4.4 Discord notifications
Rich embeds via webhooks into a private single-user server:

- `#remote-it`: new matching remote listings
- `#id-private`: new Glints/Dealls/JobStreet/LinkedIn IT listings
- `#cpns-bumn`: new CPNS/BUMN openings and batch announcements
- `#deadlines-and-health`: upcoming application/document deadlines and scraper errors

**Security rule:** webhook URLs and API keys live only in environment variables / GitHub Secrets, never in source code.

## 5. Data model (blueprint)

- **jobs:** id, dedupe_hash, source, source_job_id, track, title, company, location, geo_eligibility, work_mode, timezone_overlap, seniority, hiring_type, salary_raw, salary_monthly_idr, deadline_at, posted_at, apply_url, description_snippet, feed_status (new, saved, dismissed), created_at
- **applications:** id, job_id (FK), stage, cv_version, applied_at, next_action_date, next_action_note, stage_notes, updated_at
- **search_preferences:** id, include_keywords[], exclude_keywords[], seniority_levels[], locations[], remote_regions[], min_salary_idr, enabled_sources[], updated_at
- **document_checklist:** id, doc_name, category (CPNS, BUMN, General), status (missing, needs_update, ready), expiry_date, local_note, updated_at
- **scrape_runs:** id, source, started_at, finished_at, status (success, partial, failed), jobs_found, new_jobs_added, error_message

## 6. Milestones

### M1: Core web app, tracker & remote feeds (MVP)
**Goal:** a working personal web app live on $0 infrastructure, with automated remote job discovery, full manual/semi-auto tracking and Discord alerts.

- Dashboard with unified feed, application tracker, Settings panel (editable IT defaults) and document checklist
- Manual "Quick Add Job by URL" form, so local/BUMN jobs can be tracked before scrapers exist
- Scheduled ingestion: Himalayas, Jobicy, Remotive, Remote OK, We Work Remotely
- Deduplication and conversion to monthly IDR
- Discord alerts for new remote IT matches and deadline reminders

### M2: Indonesian private, LinkedIn guest & CPNS/BUMN scrapers
**Goal:** automated discovery across Indonesian boards, LinkedIn public listings and government/BUMN portals.

- Modular HTTP + Playwright scraper pipeline on GitHub Actions
- Scrapers for Glints, Dealls, JobStreet, KitaLulus, Kalibrr
- LinkedIn logged-out guest scraper with randomized throttling and graceful failure
- Monitors for SSCASN, ASN Karier, FHCI BUMN and selected BUMN portals
- Scraper health dashboard (`scrape_runs`) and Discord alerts when a source fails or unexpectedly returns 0 jobs

### M3: Chrome extension (clipper & autofill)
**Goal:** no more copy-pasting on logged-in sites, and faster repetitive applications.

- 1-Click Clip to Job Hub: extracts title, company, salary, deadline, JD and URL from the active tab and sends it to the web app API
- Local Master IT Profile (personal details, education, tech stack, GitHub/portfolio links, work/project history) for form autofill, always stopping for human review before submitting
- Optional local-machine scraper trigger for boards that block datacenter IPs

### M4: AI assistant & email sync (future)
**Goal:** less application effort and automated status updates.

- AI job match & summarizer: tech stack, hidden timezone/location restrictions, match score against the Master IT Profile
- AI CV & cover letter tailoring: bullet-point suggestions per job description
- Optional Gmail/email parser: reads invitations, assessment links and rejections to suggest or apply stage updates

## 7. Decisions

- **UI:** dense, filterable table feed with track tabs (All / Remote / Private / CPNS-BUMN), plus a separate Kanban board for applications.
- **Stack:** Python for background work, Next.js for the web app, Neon Postgres between them. Details in the `PROGRESS.md` decisions log.

## 8. Risks & mitigations

- **Anti-bot blocking and layout changes:** one module per platform, every run logged in `scrape_runs`, Discord alert on failure, Chrome extension (M3) as fallback.
- **LinkedIn account restriction:** no automated login or cookies. Logged-out guest endpoints for discovery; manual browsing + extension clipping when logged in.
- **Free-tier quirks:** public repo + Secrets for GitHub Actions, and a database (Neon) that sleeps when idle and wakes on its own.
