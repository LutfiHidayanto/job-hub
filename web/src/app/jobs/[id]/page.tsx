import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { Nav } from "@/components/nav";
import { MatchBadge } from "@/components/match-badge";
import { OriginalLink } from "@/components/original-link";
import { ApplyButton } from "@/components/triage";
import { Button } from "@/components/ui/button";
import { FEED_REGIONS, formatDate, formatSalary, LEVELS, SOURCE_NAMES } from "@/lib/feed";
import { getCvVersions, getPendingDocuments } from "@/lib/apply-db";
import { draftLinks, fillTemplate, findEmail } from "@/lib/cover-letter";
import { getJob } from "@/lib/jobs";
import { getKit, getSavedCoverLetter } from "@/lib/kit";

import { blockCompany, dismissJob, saveJob, setApplyEmail, unblockCompany } from "../../actions";

export default function JobPage({ params }: PageProps<"/jobs/[id]">) {
  return (
    <main className="flex w-full max-w-2xl flex-col gap-3 p-4">
      <Nav />
      <Suspense fallback={<p className="text-sm text-muted-foreground">Loading job…</p>}>
        <Detail params={params} />
      </Suspense>
    </main>
  );
}

const TRACKS: Record<string, string> = {
  remote: "Remote",
  id_private: "Indonesian private",
  cpns_bumn: "CPNS / BUMN",
};

async function Detail({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id < 1 || id > 2 ** 31 - 1) notFound();
  const job = await getJob(id);
  if (!job) notFound();
  const [cvVersions, pending, kit, savedLetter] = await Promise.all([
    getCvVersions(),
    getPendingDocuments(job.track),
    getKit(),
    getSavedCoverLetter(job.id),
  ]);
  // One click only for an address the user saved: a guess from the description must be confirmed first.
  const email = job.applyEmail;
  const guessed = job.applyEmail ? null : findEmail(job.descriptionSnippet);
  // The letter saved on the Board card wins; otherwise the template filled in for this job.
  const filled = kit.template
    ? fillTemplate(kit.template, { company: job.company, title: job.title, skills: job.matchReasons })
    : "";
  const letter = savedLetter?.trim() ? savedLetter : filled;
  const draft = email ? draftLinks({ to: email, subject: `Application for ${job.title}`, body: letter }) : null;

  const source = SOURCE_NAMES[job.source] ?? job.source;
  const facts: [string, React.ReactNode][] = [
    ["Source", <OriginalLink key="s" href={job.applyUrl}>{source}</OriginalLink>],
    ["Track", TRACKS[job.track] ?? job.track],
    ["Location", job.location || "—"],
    ["Open to", FEED_REGIONS[job.geoEligibility ?? ""] ?? "—"],
    ["Work mode", job.workMode ?? "—"],
    ["Level", LEVELS[job.seniority ?? ""] ?? "—"],
    ["Salary", formatSalary(job.salaryMonthlyIdr, job.salaryRaw)],
    ["Posted", formatDate(job.postedAt, true)],
    ["Deadline", formatDate(job.deadlineAt, true)],
  ];

  return (
    <>
      <Link href="/" className="text-sm underline underline-offset-2">
        ← Feed
      </Link>
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-semibold">{job.title}</h2>
        <p className="text-sm text-muted-foreground">{job.company}</p>
        {job.blocked && (
          <p className="text-sm font-medium text-red-700 dark:text-red-400">⛔ Blocked company</p>
        )}
        {job.restrictionNote && (
          <p className="text-sm text-amber-700 dark:text-amber-400">⚠ {job.restrictionNote}</p>
        )}
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <MatchBadge score={job.matchScore} />
          {job.matchReasons && job.matchReasons.length > 0 && (
            <span className="text-muted-foreground">Matches: {job.matchReasons.join(", ")}</span>
          )}
        </div>
      </div>

      {pending.length > 0 && (
        <div className="rounded-md border border-amber-600/40 p-3 text-sm">
          <p className="font-medium text-amber-700 dark:text-amber-400">
            ⚠ Check these documents before you apply
          </p>
          <ul className="mt-1 list-disc pl-5">
            {pending.map((doc) => (
              <li key={doc.docName}>
                {doc.docName} <span className="text-muted-foreground">({doc.reason})</span>
              </li>
            ))}
          </ul>
          <Link href="/documents" className="text-xs underline underline-offset-2">
            Open the checklist
          </Link>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <ApplyButton job={job} cvVersions={cvVersions} large />
        {draft && (
          <ApplyButton job={job} cvVersions={cvVersions} large openUrl={draft.gmail} label="Email application" />
        )}
        {job.feedStatus === "saved" ? (
          <span className="self-center text-sm font-medium">Saved</span>
        ) : (
          <>
            <form action={saveJob.bind(null, job.id)}>
              <Button type="submit">Save</Button>
            </form>
            <form action={dismissJob.bind(null, job.id)}>
              <Button type="submit" variant="ghost">
                Dismiss
              </Button>
            </form>
          </>
        )}
        <form action={(job.blocked ? unblockCompany : blockCompany).bind(null, job.id)}>
          <Button type="submit" variant="outline">
            {job.blocked ? "Unblock company" : "Block company"}
          </Button>
        </form>
        <a
          href={job.applyUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-8 items-center rounded-lg border px-2.5 text-sm hover:bg-muted"
        >
          Open original listing
        </a>
      </div>

      {draft && email && (
        <p className="text-xs text-muted-foreground">
          Email application opens a draft to {email} in Gmail
          {letter ? "" : " (no cover letter yet: add a template in Settings)"}. Attach your CV and
          press Send yourself.{" "}
          <a href={draft.mailto} className="underline underline-offset-2">
            Use your mail app instead
          </a>
          .{draft.truncated && " The letter was shortened to fit the link."}
        </p>
      )}

      <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 text-sm">
        {facts.map(([name, value]) => (
          <div key={name} className="contents">
            <dt className="text-muted-foreground">{name}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>

      {guessed && (
        <form action={setApplyEmail.bind(null, job.id)} className="flex flex-wrap items-center gap-2 text-sm">
          <input type="hidden" name="applyEmail" value={guessed} />
          <span className="text-muted-foreground">The listing mentions {guessed}.</span>
          <Button type="submit" variant="outline" size="sm" className="h-11 md:h-7">
            Use it for email applications
          </Button>
        </form>
      )}

      <form action={setApplyEmail.bind(null, job.id)} className="flex flex-wrap items-center gap-2 text-sm">
        <label htmlFor="applyEmail" className="text-muted-foreground">
          Application email
        </label>
        <input
          id="applyEmail"
          name="applyEmail"
          type="email"
          maxLength={254}
          placeholder={guessed ?? "hr@company.com"}
          defaultValue={job.applyEmail ?? ""}
          className="h-11 min-w-0 flex-1 rounded-md border bg-background px-2 text-sm md:h-8"
        />
        <Button type="submit" variant="outline" size="sm" className="h-11 md:h-7">
          Save
        </Button>
      </form>

      <section className="flex flex-col gap-1">
        <h3 className="text-sm font-medium">Description</h3>
        {job.descriptionSnippet ? (
          <p className="text-sm whitespace-pre-line">{job.descriptionSnippet}</p>
        ) : (
          <p className="text-sm text-muted-foreground">The source gave no description.</p>
        )}
        <p className="text-xs text-muted-foreground">
          Only the start of the listing is stored. Read the rest at{" "}
          <OriginalLink href={job.applyUrl}>{source}</OriginalLink>.
        </p>
      </section>
    </>
  );
}
