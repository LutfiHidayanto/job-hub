import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { AiPromptBox } from "@/components/ai-prompt-box";
import { CopyButton } from "@/components/copy-button";
import { CoverLetterBox } from "@/components/cover-letter-box";
import { PageShell } from "@/components/page-shell";
import { OriginalLink } from "@/components/original-link";
import { Button } from "@/components/ui/button";
import { getPendingDocuments } from "@/lib/apply-db";
import { getApplication, listStages } from "@/lib/board";
import { fillTemplate } from "@/lib/cover-letter";
import { getKit } from "@/lib/kit";
import { FEED_SOURCES } from "@/lib/feed";
import { MAX_DATE, MIN_DATE } from "@/lib/form";

import { updateApplication } from "../actions";

export default function ApplicationPage({ params }: PageProps<"/board/[id]">) {
  return (
    <PageShell width="narrow" title="Application" subtitle="Dates, notes, your cover letter and saved answers.">
      <Suspense fallback={<p className="text-sm text-muted-foreground">Loading application…</p>}>
        <Detail params={params} />
      </Suspense>
    </PageShell>
  );
}

const field = "h-11 rounded-lg border bg-card px-3 text-sm md:h-9";

async function Detail({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id < 1 || id > 2 ** 31 - 1) notFound();
  const [application, stages, kit] = await Promise.all([getApplication(id), listStages(), getKit()]);
  if (!application) notFound();
  const pending = await getPendingDocuments(application.track);
  const filled = kit.template
    ? fillTemplate(kit.template, {
        company: application.company,
        title: application.title,
        skills: application.matchReasons,
      })
    : null;

  return (
    <>
      <div>
        <h2 className="text-base font-semibold">{application.title}</h2>
        <p className="text-sm text-muted-foreground">
          {application.company} ·{" "}
          <OriginalLink href={application.applyUrl}>
            {FEED_SOURCES[application.source] ?? application.source}
          </OriginalLink>
        </p>
        {application.matchReasons && application.matchReasons.length > 0 && (
          <p className="text-xs text-muted-foreground">Matches your skills: {application.matchReasons.join(", ")}</p>
        )}
      </div>
      {pending.length > 0 && (
        <div className="rounded-md border border-amber-600/40 p-3 text-sm">
          <p className="font-medium text-amber-700 dark:text-amber-400">⚠ Documents to sort out first</p>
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
      <AiPromptBox applicationId={application.id} />
      {/* The key drops old field values when a saved application is opened again. */}
      <form
        key={application.updatedAt}
        action={updateApplication.bind(null, application.id)}
        className="flex flex-col gap-3 text-sm"
      >
        <label className="flex flex-col gap-1">
          Stage
          <select name="stageId" defaultValue={application.stageId} className={field}>
            {stages.map((stage) => (
              <option key={stage.id} value={stage.id}>
                {stage.name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          CV version
          <input
            name="cvVersion"
            maxLength={200}
            defaultValue={application.cvVersion ?? ""}
            className={field}
          />
        </label>
        {(
          [
            ["appliedAt", "Applied date"],
            ["deadlineAt", "Deadline"],
            ["nextActionDate", "Next action date"],
          ] as const
        ).map(([name, label]) => (
          <label key={name} className="flex flex-col gap-1">
            {label}
            <input
              type="date"
              name={name}
              min={MIN_DATE}
              max={MAX_DATE}
              defaultValue={application[name] ?? ""}
              className={field}
            />
          </label>
        ))}
        <label className="flex flex-col gap-1">
          Next action
          <input
            name="nextActionNote"
            maxLength={500}
            defaultValue={application.nextActionNote ?? ""}
            className={field}
          />
        </label>
        <label className="flex flex-col gap-1">
          Stage notes
          <textarea
            name="stageNotes"
            rows={8}
            maxLength={10_000}
            defaultValue={application.stageNotes ?? ""}
            className="rounded-lg border bg-card px-2 py-1"
          />
        </label>
        <CoverLetterBox defaultValue={application.coverLetter ?? ""} filled={filled} />
        <div className="flex items-center gap-3">
          <Button type="submit">Save</Button>
          <Link href="/board" className="underline">
            Cancel
          </Link>
        </div>
      </form>
      <section className="flex flex-col gap-3 rounded-xl border bg-card p-5 text-sm shadow-xs">
        <h3 className="text-base font-semibold">Saved answers</h3>
        {kit.answers.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            Answers you reuse on forms (notice period, salary, why this company) live in{" "}
            <Link href="/settings" className="underline">
              Settings
            </Link>
            .
          </p>
        ) : (
          <ul className="flex flex-col divide-y rounded-lg border">
            {kit.answers.map((item) => (
              <li key={item.id} className="flex flex-col gap-1 px-3 py-2">
                <div className="flex items-start justify-between gap-2">
                  <span className="font-medium">{item.question}</span>
                  <CopyButton text={item.answer} />
                </div>
                <span className="whitespace-pre-wrap text-muted-foreground">{item.answer}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
