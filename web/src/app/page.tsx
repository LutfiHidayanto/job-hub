import Link from "next/link";
import { Suspense } from "react";

import { Nav } from "@/components/nav";
import { JobLink } from "@/components/job-link";
import { Button } from "@/components/ui/button";
import {
  feedHref,
  formatSalary,
  LEVELS,
  matchLabel,
  PAGE_LIMIT,
  parseFilters,
  FEED_REGIONS,
  SORTS,
  SOURCE_NAMES,
  TABS,
  type FeedFilters,
  type SearchParams,
} from "@/lib/feed";
import { listJobs } from "@/lib/jobs";

import { blockCompany, dismissJob, saveJob, unblockCompany } from "./actions";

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
  const jobs = await listJobs(filters);

  return (
    <>
      <nav className="flex gap-1">
        {TABS.map((tab) => (
          <Link
            key={tab.value}
            href={feedHref({ ...filters, tab: tab.value })}
            aria-current={filters.tab === tab.value ? "page" : undefined}
            className="rounded-md px-3 py-1 text-sm hover:bg-muted aria-[current=page]:bg-primary aria-[current=page]:text-primary-foreground"
          >
            {tab.label}
          </Link>
        ))}
      </nav>
      <Filters filters={filters} />
      <p className="text-xs text-muted-foreground">
        {jobs.length === PAGE_LIMIT ? `Newest ${PAGE_LIMIT} jobs` : `${jobs.length} jobs`}
      </p>
      <div className="overflow-x-auto">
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
              <tr key={job.id} className="border-b align-top hover:bg-muted/50">
                <td className="px-2 py-1 whitespace-nowrap">{formatDate(job.postedAt)}</td>
                <td className="px-2 py-1">
                  <JobLink href={job.applyUrl} jobId={job.id}>
                    {job.title}
                  </JobLink>
                  <div className="text-xs text-muted-foreground">{job.company}</div>
                  {job.blocked && (
                    <div className="text-xs font-medium text-red-700 dark:text-red-400">
                      ⛔ Blocked company
                    </div>
                  )}
                  <form action={(job.blocked ? unblockCompany : blockCompany).bind(null, job.id)}>
                    <button
                      type="submit"
                      className="text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground"
                      title={
                        job.blocked
                          ? "Removes the matching entries from the blocked list in Settings"
                          : "Adds this company to the blocked list in Settings"
                      }
                    >
                      {job.blocked ? "Unblock company" : "Block company"}
                    </button>
                  </form>
                  {job.matchReasons && job.matchReasons.length > 0 && (
                    <div className="text-xs text-muted-foreground">Matches: {job.matchReasons.join(", ")}</div>
                  )}
                  {job.restrictionNote && (
                    <div className="text-xs text-amber-700 dark:text-amber-400">⚠ {job.restrictionNote}</div>
                  )}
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
                  {job.feedStatus === "saved" ? (
                    <span className="text-xs font-medium">Saved</span>
                  ) : (
                    <div className="flex gap-1">
                      <form action={saveJob.bind(null, job.id)}>
                        <Button type="submit" size="xs">
                          Save
                        </Button>
                      </form>
                      <form action={dismissJob.bind(null, job.id)}>
                        <Button type="submit" size="xs" variant="ghost">
                          Dismiss
                        </Button>
                      </form>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

const BADGE = {
  Strong: "bg-primary text-primary-foreground",
  Maybe: "border",
  Weak: "border border-dashed text-muted-foreground",
};

function MatchBadge({ score }: { score: number | null }) {
  const label = matchLabel(score);
  if (!label) return <span className="text-muted-foreground">—</span>;
  return (
    <span
      className={`rounded px-1.5 py-0.5 text-xs ${BADGE[label]}`}
      title={`Better than ${Math.round((score ?? 0) * 100)}% of jobs`}
    >
      {label}
    </span>
  );
}

function Filters({ filters }: { filters: FeedFilters }) {
  const field = "h-8 rounded-md border bg-background px-2 text-sm";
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

function formatDate(value: string | null): string {
  if (!value) return "—";
  return new Date(value).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "Asia/Jakarta",
  });
}
