import { Search } from "lucide-react";
import Link from "next/link";
import { Fragment, Suspense } from "react";

import { Card } from "@/components/card";
import { BlockToggle, JobSkills, JobWarnings } from "@/components/job-bits";
import { JobLink } from "@/components/job-link";
import { MatchBadge } from "@/components/match-badge";
import { OverflowMenu } from "@/components/overflow-menu";
import { PageShell } from "@/components/page-shell";
import { Pill } from "@/components/pill";
import { ApplyButton, FeedKeys, SaveDismiss } from "@/components/triage";
import { Button } from "@/components/ui/button";
import { getCvVersions } from "@/lib/apply-db";
import {
  AGE_FILTER,
  CATEGORIES,
  PAY_FILTER,
  WORK_MODES,
  feedHref,
  formatDate,
  formatExperience,
  FRESH_FILTER,
  formatSalary,
  LEVELS,
  PAGE_LIMIT,
  parseFilters,
  FEED_REGIONS,
  SORTS,
  FEED_SOURCES,
  TABS,
  type FeedFilters,
  type SearchParams,
} from "@/lib/feed";
import { CITIES } from "@/lib/cities";
import { listJobs } from "@/lib/jobs";
import { TECH_SKILLS } from "@/lib/skills";

export default function Home({ searchParams }: PageProps<"/">) {
  return (
    <PageShell
      width="wide"
      title="Feed"
      subtitle="Fresh IT jobs from your sources. Press ? for keyboard shortcuts."
    >
      <Suspense fallback={<p className="text-sm text-muted-foreground">Loading jobs…</p>}>
        <Feed searchParams={searchParams} />
      </Suspense>
    </PageShell>
  );
}

async function Feed({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const filters = parseFilters(await searchParams);
  const [jobs, cvVersions] = await Promise.all([listJobs(filters), getCvVersions()]);

  return (
    <>
      <FeedKeys />
      <div className="flex flex-col gap-3">
        <nav aria-label="Track" className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-lg bg-muted p-1">
          {TABS.map((tab) => (
            <Link
              key={tab.value}
              href={feedHref({ ...filters, tab: tab.value })}
              aria-current={filters.tab === tab.value ? "page" : undefined}
              className="flex min-h-11 items-center rounded-md px-3 text-sm whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground aria-[current=page]:bg-card aria-[current=page]:font-medium aria-[current=page]:text-foreground aria-[current=page]:shadow-sm md:min-h-8"
            >
              {tab.label}
            </Link>
          ))}
        </nav>
        <Filters filters={filters} />
      </div>
      <p className="text-sm text-muted-foreground">
        {jobs.length === PAGE_LIMIT ? `Showing the ${filters.sort === "match" ? "best" : "newest"} ${PAGE_LIMIT} jobs` : `${jobs.length} jobs`}
      </p>
      {jobs.length === 0 ? (
        <Card className="p-6 text-sm text-muted-foreground">
          No jobs match these filters.{" "}
          <Link href="/" className="text-primary underline underline-offset-2">
            Clear the filters
          </Link>{" "}
          or wait for the next ingest run.
        </Card>
      ) : (
        <Card>
          <ul className="divide-y">
            {jobs.map((job) => {
              const formatted = formatSalary(job.salaryMonthlyIdr, job.salaryRaw);
              const salary = formatted === "—" ? null : formatted;
              const place = job.location || FEED_REGIONS[job.geoEligibility ?? ""];
              const level = LEVELS[job.seniority ?? ""];
              const category = job.category === "other" ? null : CATEGORIES[job.category ?? ""];
              const experience = formatExperience(job.minYears, job.maxYears);
              const source = FEED_SOURCES[job.source] ?? job.source;
              return (
                <li
                  key={job.id}
                  data-job-row
                  data-job-id={job.id}
                  className="flex flex-col gap-3 px-4 py-3 transition-colors first:rounded-t-xl last:rounded-b-xl hover:bg-muted/40 data-[active=true]:bg-accent data-[active=true]:ring-2 data-[active=true]:ring-primary/40 data-[active=true]:ring-inset md:flex-row md:items-center md:gap-5"
                >
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <Link
                        href={`/jobs/${job.id}`}
                        data-act="detail"
                        className="-my-3 inline-flex items-center py-3 font-medium leading-snug hover:text-primary md:my-0 md:py-0"
                      >
                        {job.title}
                      </Link>
                      {job.blocked && <Pill tone="danger">Blocked company</Pill>}
                      {job.freshGrad && <Pill tone="success">Fresh grads OK</Pill>}
                    </div>
                    <p className="flex flex-wrap items-center gap-x-1.5 text-sm text-muted-foreground">
                      <span className="text-foreground/80">{job.company}</span>
                      {place && (
                        <>
                          <span aria-hidden>·</span>
                          <span className="max-w-72 truncate" title={place}>
                            {place}
                          </span>
                        </>
                      )}
                      {[level, category, experience].map(
                        (part) =>
                          part && (
                            <Fragment key={part}>
                              <span aria-hidden>·</span>
                              <span>{part}</span>
                            </Fragment>
                          ),
                      )}
                    </p>
                    <p className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
                      <span>via</span>
                      <JobLink
                        href={job.applyUrl}
                        jobId={job.id}
                        className="inline-block py-1.5 underline-offset-2 hover:underline md:py-0"
                      >
                        {source}
                      </JobLink>
                      {job.postedAt && (
                        <>
                          <span aria-hidden>·</span>
                          <span className="tabular-nums">Posted {formatDate(job.postedAt)}</span>
                        </>
                      )}
                    </p>
                    <JobSkills skills={job.skills} />
                    <JobWarnings job={job} />
                  </div>
                  <div className="flex items-center gap-3 md:w-64 md:justify-end">
                    {salary && <span className="text-sm whitespace-nowrap tabular-nums md:text-right">{salary}</span>}
                    <MatchBadge score={job.matchScore} />
                  </div>
                  <div className="flex flex-wrap items-center gap-2 md:flex-nowrap md:justify-end">
                    <ApplyButton job={job} cvVersions={cvVersions} />
                    <SaveDismiss job={job} />
                    <OverflowMenu>
                      <BlockToggle job={job} />
                    </OverflowMenu>
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </>
  );
}

function Filters({ filters }: { filters: FeedFilters }) {
  const field = "h-11 rounded-lg border bg-card px-3 text-sm md:h-9";
  const selects = [
    { name: "sort", all: "Newest", options: { match: SORTS.match } },
    { name: "source", all: "All sources", options: FEED_SOURCES },
    { name: "region", all: "All regions", options: FEED_REGIONS },
    { name: "level", all: "All levels", options: LEVELS },
    { name: "category", all: "All categories", options: CATEGORIES },
    { name: "fresh", all: "Any experience", options: FRESH_FILTER },
    { name: "city", all: "All cities", options: Object.fromEntries(CITIES.map((city) => [city, city])) },
  ] as const;
  // Less used ones fold away, so a phone still shows jobs without much scrolling.
  const extras = [
    { name: "mode", all: "Any work mode", options: WORK_MODES },
    { name: "pay", all: "Any salary", options: PAY_FILTER },
    { name: "days", all: "Any date", options: AGE_FILTER },
  ] as const;
  const extraOn = Boolean(filters.mode || filters.pay || filters.days || filters.minpay);

  return (
    // The key resets the fields when a tab or Clear link changes the URL.
    <form key={feedHref(filters)} action="/" className="flex flex-wrap items-center gap-2">
      {filters.tab && <input type="hidden" name="tab" value={filters.tab} />}
      <div className="relative min-w-48 flex-1 md:max-w-xs">
        <Search
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <input
          name="q"
          type="search"
          aria-label="Search title or company"
          placeholder="Search title or company"
          defaultValue={filters.q}
          className={`${field} w-full pl-9`}
        />
      </div>
      {selects.map(({ name, all, options }) => (
        <select key={name} name={name} aria-label={all} defaultValue={filters[name]} className={field}>
          <option value="">{all}</option>
          {Object.entries(options).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      ))}
      <input
        name="skill"
        aria-label="Skill"
        placeholder="Skill, e.g. React"
        list="skill-names"
        maxLength={50}
        defaultValue={filters.skill}
        className={`${field} w-40`}
      />
      <datalist id="skill-names">
        {TECH_SKILLS.map((skill) => (
          <option key={skill} value={skill} />
        ))}
      </datalist>
      <details open={extraOn} className="w-full">
        <summary className="inline-flex min-h-11 cursor-pointer items-center px-2 text-sm text-muted-foreground hover:text-foreground md:min-h-9">
          More filters
        </summary>
        <div className="flex flex-wrap items-center gap-2 pt-2">
          {extras.map(({ name, all, options }) => (
            <select key={name} name={name} aria-label={all} defaultValue={filters[name]} className={field}>
              <option value="">{all}</option>
              {Object.entries(options).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          ))}
          <input
            name="minpay"
            inputMode="decimal"
            aria-label="Minimum salary in millions of rupiah"
            placeholder="Min Rp juta"
            maxLength={5}
            defaultValue={filters.minpay}
            className={`${field} w-32`}
          />
        </div>
      </details>
      <Button type="submit" className="h-11 md:h-9">
        Filter
      </Button>
      <Link href="/" className="inline-flex min-h-11 items-center px-2 text-sm text-muted-foreground hover:text-foreground md:min-h-0">
        Clear
      </Link>
    </form>
  );
}
