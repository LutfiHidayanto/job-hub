import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { Alert } from "@/components/alert";
import { Card } from "@/components/card";
import { PageShell } from "@/components/page-shell";
import { Pill } from "@/components/pill";
import { MatchBadge } from "@/components/match-badge";
import { OriginalLink } from "@/components/original-link";
import { ApplyButton } from "@/components/triage";
import { Button } from "@/components/ui/button";
import { CATEGORIES, feedHref, FEED_REGIONS, formatDate, formatExperience, formatSalary, LEVELS, parseFilters, SOURCE_NAMES } from "@/lib/feed";
import { getCvVersions, getPendingDocuments } from "@/lib/apply-db";
import { draftLinks, fillTemplate, findEmail } from "@/lib/cover-letter";
import { getJob } from "@/lib/jobs";
import { getKit, getSavedCoverLetter } from "@/lib/kit";

import { blockCompany, dismissJob, saveJob, setApplyEmail, unblockCompany } from "../../actions";

export default function JobPage({ params }: PageProps<"/jobs/[id]">) {
  return (
    <PageShell width="narrow">
      <Suspense fallback={<p className="text-sm text-muted-foreground">Loading job…</p>}>
        <Detail params={params} />
      </Suspense>
    </PageShell>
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
  const formattedSalary = formatSalary(job.salaryMonthlyIdr, job.salaryRaw);
  const salary = formattedSalary === "—" ? null : formattedSalary;
  const facts: [string, React.ReactNode][] = [
    ["Source", <OriginalLink key="s" href={job.applyUrl}>{source}</OriginalLink>],
    ["Track", TRACKS[job.track]],
    ["Location", job.location],
    ["Open to", FEED_REGIONS[job.geoEligibility ?? ""]],
    ["Work mode", job.workMode],
    ["Level", LEVELS[job.seniority ?? ""]],
    ["Category", CATEGORIES[job.category ?? ""]],
    ["Experience", formatExperience(job.minYears, job.maxYears) ?? "Not stated"],
    ["Fresh graduates", job.freshGrad === null ? "Not stated" : job.freshGrad ? "OK" : "No"],
    ["Salary", salary],
    ["Posted", job.postedAt ? formatDate(job.postedAt, true) : null],
    ["Deadline", job.deadlineAt ? formatDate(job.deadlineAt, true) : null],
  ];
  const shown = facts.filter(([, value]) => value);

  return (
    <>
      <Link href="/" className="inline-flex min-h-11 items-center text-sm text-muted-foreground hover:text-foreground md:min-h-0">
        ← Back to the Feed
      </Link>

      <Card className="flex flex-col gap-4 p-5">
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <MatchBadge score={job.matchScore} />
            {job.blocked && <Pill tone="danger">Blocked company</Pill>}
            {job.feedStatus === "saved" && <Pill tone="accent">Saved</Pill>}
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">{job.title}</h1>
          <p className="text-muted-foreground">{job.company}</p>
          {job.matchReasons && job.matchReasons.length > 0 && (
            <p className="text-sm text-muted-foreground">Matches your skills: {job.matchReasons.join(", ")}</p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ApplyButton job={job} cvVersions={cvVersions} large />
          {draft && (
            <ApplyButton job={job} cvVersions={cvVersions} large openUrl={draft.gmail} label="Email application" variant="outline" />
          )}
          {job.feedStatus !== "saved" && (
            <form action={saveJob.bind(null, job.id)}>
              <Button type="submit" variant="outline" className="h-11 px-4">
                Save
              </Button>
            </form>
          )}
          {job.feedStatus !== "saved" && (
            <form action={dismissJob.bind(null, job.id)}>
              <Button type="submit" variant="ghost" className="h-11 px-4">
                Dismiss
              </Button>
            </form>
          )}
          <a
            href={job.applyUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-11 items-center rounded-lg border bg-card px-4 text-sm hover:bg-muted"
          >
            Open original listing
          </a>
          <form action={(job.blocked ? unblockCompany : blockCompany).bind(null, job.id)}>
            <Button type="submit" variant="ghost" className="h-11 px-4 text-muted-foreground">
              {job.blocked ? "Unblock company" : "Block company"}
            </Button>
          </form>
        </div>
        {draft && email && (
          <p className="text-xs text-muted-foreground">
            Email application opens a draft to {email} in Gmail
            {letter ? "" : " (no cover letter yet: add a template in Settings)"}. Attach your CV and press Send
            yourself.{" "}
            <a href={draft.mailto} className="text-primary underline underline-offset-2">
              Use your mail app instead
            </a>
            .{draft.truncated && " The letter was shortened to fit the link."}
          </p>
        )}
      </Card>

      {job.blocked && (
        <Alert tone="danger">
          This company matches your blocked list, so it gets no Discord alerts and sorts last by best match.
        </Alert>
      )}
      {job.restrictionNote && <Alert tone="warning">⚠ {job.restrictionNote}</Alert>}
      {pending.length > 0 && (
        <Alert tone="warning">
          <p className="font-medium">Check these documents before you apply</p>
          <ul className="mt-1 list-disc pl-5">
            {pending.map((doc) => (
              <li key={doc.docName}>
                {doc.docName} <span className="opacity-70">({doc.reason})</span>
              </li>
            ))}
          </ul>
          <Link href="/documents" className="text-xs underline underline-offset-2">
            Open the checklist
          </Link>
        </Alert>
      )}
      {guessed && (
        <Alert tone="info" className="flex flex-wrap items-center gap-2">
          <form action={setApplyEmail.bind(null, job.id)} className="flex flex-wrap items-center gap-2">
            <input type="hidden" name="applyEmail" value={guessed} />
            <span>The listing mentions {guessed}.</span>
            <Button type="submit" variant="outline" size="sm" className="h-11 md:h-7">
              Use it for email applications
            </Button>
          </form>
        </Alert>
      )}

      <Card className="p-5">
        <h2 className="mb-3 text-sm font-semibold">Details</h2>
        <dl className="grid grid-cols-1 gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
          {shown.map(([name, value]) => (
            <div key={name} className="flex flex-col">
              <dt className="text-xs text-muted-foreground">{name}</dt>
              <dd className="tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      </Card>

      {job.skills && job.skills.length > 0 && (
        <Card className="p-5">
          <h2 className="mb-2 text-sm font-semibold">Skills asked for</h2>
          <ul className="flex flex-wrap gap-2">
            {job.skills.map((skill) => (
              <li key={skill}>
                <Link
                  href={feedHref({ ...parseFilters({}), skill })}
                  className="inline-flex min-h-11 items-center rounded-full bg-muted px-3 text-xs hover:bg-primary/10 hover:text-primary md:min-h-7"
                >
                  {skill}
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card className="p-5">
        <h2 className="mb-2 text-sm font-semibold">Description</h2>
        {job.descriptionSnippet ? (
          <p className="text-sm leading-relaxed whitespace-pre-line">{job.descriptionSnippet}</p>
        ) : (
          <p className="text-sm text-muted-foreground">The source gave no description.</p>
        )}
        <p className="mt-3 text-xs text-muted-foreground">
          Only the start of the listing is stored. Read the rest at{" "}
          <OriginalLink href={job.applyUrl}>{source}</OriginalLink>.
        </p>
      </Card>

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
          className="h-11 min-w-0 flex-1 rounded-lg border bg-card px-3 text-sm md:h-9"
        />
        <Button type="submit" variant="outline" className="h-11 md:h-9">
          Save
        </Button>
      </form>
    </>
  );
}
