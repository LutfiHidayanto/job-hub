import Link from "next/link";
import { Suspense } from "react";

import { MatchBadge } from "@/components/match-badge";
import { Nav } from "@/components/nav";
import { formatDate } from "@/lib/feed";
import { daysBetween, getToday, relativeDays } from "@/lib/today";

export default function TodayPage() {
  return (
    <main className="flex w-full max-w-3xl flex-col gap-4 p-4">
      <Nav />
      <Suspense fallback={<p className="text-sm text-muted-foreground">Loading today…</p>}>
        <Dashboard />
      </Suspense>
    </main>
  );
}

type Item = { jobId: number; title: string; company: string; detail: React.ReactNode };

function Section({ title, hint, items, empty }: { title: string; hint: string; items: Item[]; empty: string }) {
  return (
    <section className="flex flex-col gap-1">
      <h2 className="flex items-baseline gap-2 font-semibold">
        {title}
        {items.length > 0 && <span className="text-xs font-normal text-muted-foreground">{items.length}</span>}
      </h2>
      <p className="text-xs text-muted-foreground">{hint}</p>
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">{empty}</p>
      ) : (
        <ul className="flex flex-col divide-y rounded-lg border">
          {items.map((item) => (
            <li key={item.jobId}>
              <Link href={`/jobs/${item.jobId}`} className="flex min-h-11 flex-col gap-0.5 px-3 py-2 hover:bg-muted/50">
                <span className="text-sm font-medium">{item.title}</span>
                <span className="text-xs text-muted-foreground">
                  {item.company} · {item.detail}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

async function Dashboard() {
  const data = await getToday();
  const { today } = data;
  const ago = (date: string) => relativeDays(daysBetween(today, date));

  return (
    <>
      <h1 className="text-lg font-semibold">Today · {formatDate(today, true)}</h1>
      <Section
        title="Deadlines this week"
        hint="Saved jobs you have not applied to yet, closing in the next 7 days."
        empty="No deadlines in the next 7 days."
        items={data.deadlines.map((row) => ({
          ...row,
          detail: `closes ${formatDate(row.date)} (${ago(row.date)})`,
        }))}
      />
      <Section
        title="Next actions due"
        hint="The next step you set on a Board card, due today or overdue."
        empty="Nothing due."
        items={data.actions.map((row) => ({
          ...row,
          detail: `${row.note ? `${row.note}, ` : ""}${formatDate(row.date)} (${ago(row.date!)})`,
        }))}
      />
      <Section
        title="Saved, not applied"
        hint="Saved jobs still waiting for you, longest first."
        empty="No saved jobs waiting."
        items={data.saved.map((row) => ({
          ...row,
          detail: `saved ${relativeDays(daysBetween(today, row.since.slice(0, 10)))}`,
        }))}
      />
      <Section
        title="New strong matches"
        hint="Jobs from the last 7 days the recommender scores Strong, not dismissed or blocked."
        empty="No new strong matches this week."
        items={data.strong.map((row) => ({ ...row, detail: <MatchBadge score={row.score} /> }))}
      />
      <Section
        title="Follow up"
        hint="Applied 14 or more days ago and still in Applied."
        empty="Nothing to follow up."
        items={data.followUp.map((row) => ({
          ...row,
          detail: `applied ${formatDate(row.date)} (${ago(row.date!)})`,
        }))}
      />
    </>
  );
}
