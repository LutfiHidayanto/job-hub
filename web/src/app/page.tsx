import Link from "next/link";
import { Suspense } from "react";

import { BlockToggle, JobWarnings } from "@/components/job-bits";
import { Nav } from "@/components/nav";
import { ApplyButton, FeedKeys, SaveDismiss } from "@/components/triage";
import { JobLink } from "@/components/job-link";
import { MatchBadge } from "@/components/match-badge";
import { Button } from "@/components/ui/button";
import {
  feedHref,
  formatDate,
  formatSalary,
  LEVELS,
  PAGE_LIMIT,
  parseFilters,
  FEED_REGIONS,
  SORTS,
  SOURCE_NAMES,
  TABS,
  type FeedFilters,
  type SearchParams,
} from "@/lib/feed";
import { getCvVersions } from "@/lib/apply-db";
import { listJobs } from "@/lib/jobs";


export default function Home({ searchParams }: PageProps<"/">) {
  return (
    <main className="flex w-full flex-col gap-3 p-4">
      <Nav />
      <Suspense fallback={<p className="text-sm text-muted-foreground">Loading jobs…</p>}>
        <Feed searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Feed({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const filters = parseFilters(await searchParams);
  const [jobs, cvVersions] = await Promise.all([listJobs(filters), getCvVersions()]);

  return (
    <>
      <FeedKeys />
      <nav className="flex gap-1 overflow-x-auto">
        {TABS.map((tab) => (
          <Link
            key={tab.value}
            href={feedHref({ ...filters, tab: tab.value })}
            aria-current={filters.tab === tab.value ? "page" : undefined}
            className="flex min-h-11 items-center rounded-md px-3 text-sm whitespace-nowrap hover:bg-muted aria-[current=page]:bg-primary aria-[current=page]:text-primary-foreground md:min-h-0 md:py-1"
          >
            {tab.label}
          </Link>
        ))}
      </nav>
      <Filters filters={filters} />
      <p className="text-xs text-muted-foreground">
        {jobs.length === PAGE_LIMIT ? `Newest ${PAGE_LIMIT} jobs` : `${jobs.length} jobs`}
      </p>
      {jobs.length === 0 && (
        <p className="rounded-lg border p-4 text-sm text-muted-foreground">
          No jobs match these filters.{" "}
          <Link href="/" className="underline underline-offset-2">
            Clear the filters
          </Link>{" "}
          or wait for the next ingest run.
        </p>
      )}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full text-left text-sm">
          <thead className="border-b text-xs text-muted-foreground">
            <tr>
              {["Posted", "Job", "Match", "Location", "Level", "Salary", "Source", "Actions"].map((name) => (
                <th key={name} className="px-2 py-1 font-medium">
                  {name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {jobs.map((job) => (
              <tr
                key={job.id}
                data-job-row
                data-job-id={job.id}
                className="border-b align-top hover:bg-muted/50 data-[active=true]:bg-muted data-[active=true]:outline-2 data-[active=true]:-outline-offset-2 data-[active=true]:outline-ring"
              >
                <td className="px-2 py-1 whitespace-nowrap">{formatDate(job.postedAt)}</td>
                <td className="px-2 py-1">
                  <Link href={`/jobs/${job.id}`} data-act="detail" className="underline-offset-2 hover:underline">
                    {job.title}
                  </Link>
                  <div className="text-xs text-muted-foreground">{job.company}</div>
                  <JobWarnings job={job} />
                  <BlockToggle job={job} />
                </td>
                <td className="px-2 py-1 whitespace-nowrap">
                  <MatchBadge score={job.matchScore} />
                </td>
                <td className="max-w-64 px-2 py-1">
                  {FEED_REGIONS[job.geoEligibility ?? ""] ?? "—"}
                  <div className="truncate text-xs text-muted-foreground" title={job.location ?? ""}>
                    {job.location}
                  </div>
                </td>
                <td className="px-2 py-1">{LEVELS[job.seniority ?? ""] ?? "—"}</td>
                <td className="px-2 py-1">{formatSalary(job.salaryMonthlyIdr, job.salaryRaw)}</td>
                <td className="px-2 py-1 whitespace-nowrap">
                  <JobLink href={job.applyUrl} jobId={job.id}>
                    {SOURCE_NAMES[job.source] ?? job.source}
                  </JobLink>
                </td>
                <td className="px-2 py-1 whitespace-nowrap">
                  <div className="flex gap-1">
                    <SaveDismiss job={job} />
                    <ApplyButton job={job} cvVersions={cvVersions} />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="flex flex-col gap-2 md:hidden">
        {jobs.map((job) => (
          <li
            key={job.id}
            data-job-row
            data-job-id={job.id}
            className="flex flex-col gap-1 rounded-lg border p-3 text-sm data-[active=true]:outline-2 data-[active=true]:outline-ring"
          >
            <div className="flex items-start justify-between gap-2">
              <Link href={`/jobs/${job.id}`} data-act="detail" className="-my-2 inline-block min-h-11 py-2 font-medium">
                {job.title}
              </Link>
              <MatchBadge score={job.matchScore} />
            </div>
            <div className="text-xs text-muted-foreground">
              {job.company} · {SOURCE_NAMES[job.source] ?? job.source}
            </div>
            <div className="text-xs text-muted-foreground">
              {[
                FEED_REGIONS[job.geoEligibility ?? ""],
                job.location,
                LEVELS[job.seniority ?? ""],
                formatSalary(job.salaryMonthlyIdr, job.salaryRaw) === "—"
                  ? null
                  : formatSalary(job.salaryMonthlyIdr, job.salaryRaw),
                formatDate(job.postedAt) === "—" ? null : `Posted ${formatDate(job.postedAt)}`,
              ]
                .filter(Boolean)
                .join(" · ")}
            </div>
            <JobWarnings job={job} />
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <SaveDismiss job={job} large />
              <ApplyButton job={job} cvVersions={cvVersions} large />
              <JobLink
                href={job.applyUrl}
                jobId={job.id}
                className="inline-flex min-h-11 items-center px-2 text-xs underline underline-offset-2"
              >
                Open at {SOURCE_NAMES[job.source] ?? job.source}
              </JobLink>
              <BlockToggle job={job} large />
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

function Filters({ filters }: { filters: FeedFilters }) {
  const field = "h-11 rounded-md border bg-background px-2 text-sm md:h-8";
  const selects = [
    { name: "sort", all: "Newest", options: { match: SORTS.match } },
    { name: "source", all: "All sources", options: SOURCE_NAMES },
    { name: "region", all: "All regions", options: FEED_REGIONS },
    { name: "level", all: "All levels", options: LEVELS },
  ] as const;

  return (
    // The key resets the fields when a tab or Clear link changes the URL.
    <form key={feedHref(filters)} action="/" className="flex flex-wrap gap-2">
      {filters.tab && <input type="hidden" name="tab" value={filters.tab} />}
      <input
        name="q"
        type="search"
        aria-label="Search title or company"
        placeholder="Title or company"
        defaultValue={filters.q}
        className={field}
      />
      {selects.map(({ name, all, options }) => (
        <select
          key={name}
          name={name}
          aria-label={all}
          defaultValue={filters[name]}
          className={field}
        >
          <option value="">{all}</option>
          {Object.entries(options).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      ))}
      <Button type="submit" variant="outline">
        Filter
      </Button>
      <Link href="/" className="self-center text-sm underline">
        Clear
      </Link>
    </form>
  );
}
