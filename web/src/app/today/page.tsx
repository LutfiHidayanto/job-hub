import Link from "next/link";
import { Suspense } from "react";

import { Card } from "@/components/card";
import { MatchBadge } from "@/components/match-badge";
import { PageShell } from "@/components/page-shell";
import { Pill } from "@/components/pill";
import { formatDate } from "@/lib/feed";
import { daysBetween, relativeDays } from "@/lib/dates";
import { todayJakarta } from "@/lib/apply";
import { countLabel, getToday } from "@/lib/today";

export default function TodayPage() {
  return (
    <PageShell title="Today" subtitle="What needs you now, and what is new.">
      <Link
        href="/insights"
        className="inline-flex min-h-11 w-fit items-center text-sm text-primary underline underline-offset-2 md:min-h-0"
      >
        See what your jobs ask for →
      </Link>
      <Suspense fallback={<p className="text-sm text-muted-foreground">Loading today…</p>}>
        <Dashboard />
      </Suspense>
    </PageShell>
  );
}

type Item = { jobId: number; title: string; company: string; detail: React.ReactNode };

function Section({ title, hint, items }: { title: string; hint: string; items: Item[] }) {
  return (
    <section className="flex flex-col gap-2">
      <div>
        <h2 className="flex items-center gap-2 font-semibold">
          {title}
          <Pill tone="accent">{countLabel(items.length)}</Pill>
        </h2>
        <p className="text-sm text-muted-foreground">{hint}</p>
      </div>
      <Card>
        <ul className="divide-y">
          {items.map((item) => (
            <li key={item.jobId}>
              <Link
                href={`/jobs/${item.jobId}`}
                className="flex min-h-11 flex-col gap-0.5 px-4 py-3 transition-colors first:rounded-t-xl last:rounded-b-xl hover:bg-muted/40"
              >
                <span className="text-sm font-medium">{item.title}</span>
                <span className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
                  {item.company} <span aria-hidden>·</span> {item.detail}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </Card>
    </section>
  );
}

async function Dashboard() {
  const data = await getToday();
  const { today } = data;
  const ago = (date: string) => relativeDays(daysBetween(today, date));

  const sections = [
    {
      key: "deadlines",
      title: "Deadlines this week",
      hint: "Saved jobs you have not applied to yet, closing in the next 7 days.",
      items: data.deadlines.map((row) => ({
        ...row,
        detail: `closes ${formatDate(row.date)} (${ago(row.date)})`,
      })),
    },
    {
      key: "actions",
      title: "Next actions due",
      hint: "The next step you set on a Board card, due today or overdue.",
      items: data.actions.map((row) => ({
        ...row,
        detail: `${row.note ? `${row.note}, ` : ""}${formatDate(row.date)} (${ago(row.date!)})`,
      })),
    },
    {
      key: "saved",
      title: "Saved, not applied",
      hint: "Saved jobs still waiting for you, longest first.",
      items: data.saved.map((row) => ({
        ...row,
        detail: `saved ${relativeDays(daysBetween(today, todayJakarta(new Date(row.since))))}`,
      })),
    },
    {
      key: "strong",
      title: "New strong matches",
      hint: "Jobs from the last 7 days the recommender scores Strong, not dismissed or blocked.",
      items: data.strong.map((row) => ({ ...row, detail: <MatchBadge score={row.score} /> })),
    },
    {
      key: "followUp",
      title: "Follow up",
      hint: "Applied 14 or more days ago and still in Applied.",
      items: data.followUp.map((row) => ({
        ...row,
        detail: `applied ${formatDate(row.date)} (${ago(row.date!)})`,
      })),
    },
  ];
  const filled = sections.filter((section) => section.items.length > 0);
  const urgent = data.deadlines.length + data.actions.length;

  return (
    <>
      <p className="text-sm text-muted-foreground tabular-nums">{formatDate(today, true)}</p>
      <div className="grid grid-cols-2 gap-3 max-md:[&>a:last-child]:col-span-2 md:grid-cols-5">
        {sections.map((section) => (
          <a key={section.key} href={`#${section.key}`} className="rounded-xl focus-visible:outline-offset-2">
            <Card className="flex h-full flex-col gap-1 p-4 transition-colors hover:border-primary/40">
              <span className="text-2xl font-semibold tabular-nums">{countLabel(section.items.length)}</span>
              <span className="text-xs text-muted-foreground">{section.title}</span>
            </Card>
          </a>
        ))}
      </div>
      {urgent === 0 && (
        <Card className="border-emerald-300/60 bg-emerald-50 p-4 text-sm text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200">
          All clear: no deadlines this week and nothing overdue.
        </Card>
      )}
      {filled.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Nothing else to show yet. Save jobs from the{" "}
          <Link href="/" className="text-primary underline underline-offset-2">
            Feed
          </Link>{" "}
          and they will show up here.
        </p>
      ) : (
        filled.map((section) => (
          <div key={section.key} id={section.key} className="scroll-mt-20">
            <Section title={section.title} hint={section.hint} items={section.items} />
          </div>
        ))
      )}
    </>
  );
}
