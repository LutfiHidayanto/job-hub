import Link from "next/link";
import { Suspense } from "react";

import { BarList } from "@/components/bar-list";
import { Card } from "@/components/card";
import { PageShell } from "@/components/page-shell";
import { Button } from "@/components/ui/button";
import { CITIES } from "@/lib/cities";
import { CATEGORIES, feedHref, formatDate, parseFilters, TABS, WORK_MODES, type SearchParams } from "@/lib/feed";
import { getInsights, parseInsightFilters, type Insights } from "@/lib/insights";

export const metadata = { title: "Insights · Job Hub" };

export default function InsightsPage({ searchParams }: PageProps<"/insights">) {
  return (
    <PageShell
      width="wide"
      title="Insights"
      subtitle="What the jobs in your Feed ask for. This is your filtered Feed, not the whole job market."
    >
      <Suspense fallback={<p className="text-sm text-muted-foreground">Loading numbers…</p>}>
        <Content searchParams={searchParams} />
      </Suspense>
    </PageShell>
  );
}

const field = "h-11 rounded-lg border bg-card px-3 text-sm md:h-9";
const share = (count: number, of: number) => (of ? `${Math.round((count / of) * 100)}%` : "0%");

async function Content({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const filters = parseInsightFilters(await searchParams);
  const data = await getInsights(filters);
  const feed = (extra: Record<string, string>) => feedHref({ ...parseFilters({}), ...filters, ...extra });
  const stated = (count: number) => `${count} of ${data.total} jobs state this`;

  return (
    <>
      <form key={`${filters.tab}-${filters.category}-${filters.city}`} action="/insights" className="flex flex-wrap items-center gap-2">
        <select name="tab" aria-label="Track" defaultValue={filters.tab} className={field}>
          {TABS.map((tab) => (
            <option key={tab.value} value={tab.value}>
              {tab.value ? tab.label : "All tracks"}
            </option>
          ))}
        </select>
        <select name="category" aria-label="Category" defaultValue={filters.category} className={field}>
          <option value="">All categories</option>
          {Object.entries(CATEGORIES).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <select name="city" aria-label="City" defaultValue={filters.city} className={field}>
          <option value="">All cities</option>
          {CITIES.map((city) => (
            <option key={city} value={city}>
              {city}
            </option>
          ))}
        </select>
        <Button type="submit" className="h-11 md:h-9">
          Show
        </Button>
        <span className="text-sm text-muted-foreground">{data.total} jobs</span>
      </form>

      {data.total === 0 ? (
        <Card className="p-6 text-sm text-muted-foreground">No jobs match these filters.</Card>
      ) : (
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
          <Chart title="Top skills" note={`${stated(data.skills.stated)}. Percent of those.`}>
            <Skills counts={data.skills.top} of={data.skills.stated} href={(skill) => feed({ skill })} />
          </Chart>

          <Chart title="Skills you're missing" note="Asked for often, not in your match profile.">
            {!data.hasProfile ? (
              <p className="text-sm text-muted-foreground">
                Add your skills in{" "}
                <Link href="/settings" className="text-primary underline underline-offset-2">
                  Settings
                </Link>{" "}
                to see this.
              </p>
            ) : (
              <Skills counts={data.missing} of={data.skills.stated} href={(skill) => feed({ skill })} />
            )}
          </Chart>

          <Chart title="Jobs per category" note="Read from the title and the source's own category.">
            <BarList
              label="Jobs per category"
              bars={data.categories.map(({ name, count }) => ({
                label: CATEGORIES[name] ?? name,
                value: count,
                shown: String(count),
                href: feed({ category: name }),
              }))}
            />
          </Chart>

          <Chart title="Experience asked for" note={`${stated(data.years.stated)}. Minimum years.`}>
            <BarList
              label="Experience asked for"
              bars={data.years.buckets.map(({ name, count }) => ({
                label: name,
                value: count,
                shown: `${count} · ${share(count, data.years.stated)}`,
              }))}
            />
          </Chart>

          <Chart title="Fresh graduates" note={stated(data.fresh.yes + data.fresh.no)}>
            <BarList
              label="Fresh graduates"
              bars={[
                { label: "OK", value: data.fresh.yes, shown: String(data.fresh.yes), href: feed({ fresh: "yes" }) },
                { label: "Experience needed", value: data.fresh.no, shown: String(data.fresh.no) },
                { label: "Not stated", value: data.fresh.unstated, shown: String(data.fresh.unstated) },
              ]}
            />
          </Chart>

          <Chart title="Jobs per city" note={`${data.cities.stated} of ${data.total} jobs name a city. Districts are grouped.`}>
            <BarList
              label="Jobs per city"
              bars={data.cities.top.map(({ name, count }) => ({
                label: name,
                value: count,
                shown: String(count),
                href: feed({ city: name }),
              }))}
            />
          </Chart>

          <Chart title="Work mode" note={stated(data.total - data.modes.unstated)}>
            <BarList
              label="Work mode"
              bars={(["onsite", "hybrid", "remote"] as const).map((mode) => ({
                label: WORK_MODES[mode],
                value: data.modes[mode],
                shown: `${data.modes[mode]} · ${share(data.modes[mode], data.total - data.modes.unstated)}`,
                href: feed({ mode }),
              }))}
            />
          </Chart>

          <Chart title="Hiring the most" note="Companies with the most jobs in your Feed.">
            <BarList
              label="Hiring the most"
              bars={data.companies.map(({ name, count }) => ({
                label: name,
                value: count,
                shown: String(count),
                href: feed({ q: name }),
              }))}
            />
          </Chart>

          <Chart title="New jobs per week" note="By the date posted. This week is not over yet.">
            <BarList
              label="New jobs per week"
              bars={data.weeks.map(({ start, count }) => ({
                label: `Week of ${formatDate(`${start}T12:00:00+07:00`)}`,
                value: count,
                shown: String(count),
              }))}
            />
          </Chart>

          <Chart
            title="Typical salary per month"
            note="Median of jobs that show a salary; groups under 3 jobs are hidden."
          >
            <Salary title="Indonesian jobs" rows={data.salary.local} href={(category) => feed({ category, pay: "yes" })} />
            <Salary title="Remote boards" rows={data.salary.remote} href={(category) => feed({ category, tab: "remote", pay: "yes" })} />
          </Chart>
        </div>
      )}
    </>
  );
}

function Chart({ title, note, children }: { title: string; note: string; children: React.ReactNode }) {
  return (
    <Card className="flex min-w-0 flex-col gap-3 p-5">
      <div>
        <h2 className="text-base font-semibold">{title}</h2>
        <p className="text-xs text-muted-foreground">{note}</p>
      </div>
      {children}
    </Card>
  );
}

function Skills({ counts, of, href }: { counts: Insights["missing"]; of: number; href: (skill: string) => string }) {
  if (counts.length === 0) return <p className="text-sm text-muted-foreground">Nothing to show.</p>;
  return (
    <BarList
      label="Skills"
      bars={counts.map(({ name, count }) => ({
        label: name,
        value: count,
        shown: `${count} · ${share(count, of)}`,
        href: href(name),
      }))}
    />
  );
}

/** Rupiah in millions: "Rp 12,5 jt". */
const millions = (value: number) => `Rp ${(value / 1_000_000).toLocaleString("id-ID", { maximumFractionDigits: 1 })} jt`;

function Salary({
  title,
  rows,
  href,
}: {
  title: string;
  rows: Insights["salary"]["local"];
  href: (category: string) => string;
}) {
  return (
    <div className="flex flex-col gap-1">
      <h3 className="text-sm font-medium">{title}</h3>
      {rows.length === 0 ? (
        <p className="text-xs text-muted-foreground">Not enough jobs show a salary.</p>
      ) : (
        <BarList
          label={title}
          bars={rows.map(({ category, median, count }) => ({
            label: CATEGORIES[category] ?? category,
            value: median,
            shown: `${millions(median)} · ${count} jobs`,
            href: href(category),
          }))}
        />
      )}
    </div>
  );
}
