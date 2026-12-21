import { Suspense } from "react";

import { PageShell } from "@/components/page-shell";
import { loadHealth, sourceName, type Run } from "@/lib/health";

export const metadata = { title: "Source health · Job Hub" };

export default function HealthPage() {
  return (
    <PageShell width="wide" title="Health" subtitle="How each job source and ingest run is doing.">
      <p className="text-xs text-muted-foreground">
        Most sources run every 6 hours (KitaLulus and LinkedIn once a day). A source with no run in
        24 hours (36 for the daily ones) is flagged.
      </p>
      <Suspense fallback={<p className="text-sm text-muted-foreground">Loading runs…</p>}>
        <Health />
      </Suspense>
    </PageShell>
  );
}

const STATUS_STYLE: Record<string, string> = {
  success: "text-foreground",
  partial: "font-medium text-amber-600",
  failed: "font-medium text-destructive",
  never: "text-muted-foreground",
};

async function Health() {
  const { sources, recent } = await loadHealth();
  return (
    <>
      <section className="flex flex-col gap-3 rounded-xl border bg-card p-5 text-sm shadow-xs">
        <h2 className="text-base font-semibold">Sources</h2>
        <table className="w-full text-left">
          <thead className="border-b text-xs text-muted-foreground">
            <tr>
              {["Source", "Last run", "Status", "Found", "New", "Error"].map((name) => (
                <th key={name} className="px-2 py-1 font-medium">
                  {name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sources.map(({ source, name, status, stale, run }) => (
              <tr key={source} className="border-b align-top">
                <td className="px-2 py-1">{name}</td>
                <td className="px-2 py-1 whitespace-nowrap">
                  {formatTime(run?.startedAt ?? null)}
                  {run && stale && <span className="ml-1 text-destructive">(over 24 hours ago)</span>}
                </td>
                <td className={`px-2 py-1 ${STATUS_STYLE[status]}`}>
                  {status === "never" ? "No run yet" : status}
                </td>
                <td className="px-2 py-1">{run?.jobsFound ?? "—"}</td>
                <td className="px-2 py-1">{run?.newJobsAdded ?? "—"}</td>
                <td className="max-w-96 px-2 py-1 break-words text-xs text-muted-foreground">
                  {run?.errorMessage ?? ""}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section className="flex flex-col gap-3 rounded-xl border bg-card p-5 text-sm shadow-xs">
        <h2 className="text-base font-semibold">Last {recent.length} runs</h2>
        <ul className="flex flex-col gap-1">
          {recent.map((run: Run) => (
            <li key={run.id} className="flex flex-wrap gap-x-3 border-b pb-1">
              <span className="whitespace-nowrap">{formatTime(run.startedAt)}</span>
              <span>{sourceName(run.source)}</span>
              <span className={STATUS_STYLE[run.status]}>{run.status}</span>
              <span className="text-muted-foreground">
                {run.jobsFound} found, {run.newJobsAdded} new
              </span>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

function formatTime(value: string | null): string {
  if (!value) return "—";
  return new Date(value).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Jakarta",
  });
}
