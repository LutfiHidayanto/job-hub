import Link from "next/link";
import { Suspense } from "react";

import { PageShell } from "@/components/page-shell";
import { Button } from "@/components/ui/button";
import { LEVELS, REGIONS, SOURCE_NAMES, type SearchParams } from "@/lib/feed";
import { CLOSED_STAGES, MATCH_SUMMARY_MAX, MAX_EXPERIENCE, SALARY_PATTERN } from "@/lib/preferences";
import { TEMPLATE_MAX, ANSWER_MAX, QUESTION_MAX } from "@/lib/cover-letter";
import { getKit } from "@/lib/kit";
import { getPreferences, listStagesWithCounts } from "@/lib/settings";

import { addAnswer, addStage, deleteAnswer, deleteStage, saveCoverLetterTemplate, moveStage, renameStage, saveMatchProfile, savePreferences } from "./actions";

export default function SettingsPage({ searchParams }: PageProps<"/settings">) {
  return (
    <PageShell width="narrow" title="Settings" subtitle="What to fetch, how jobs are matched, and your apply kit.">
      <Suspense fallback={<p className="text-sm text-muted-foreground">Loading settings…</p>}>
        <Settings searchParams={searchParams} />
      </Suspense>
    </PageShell>
  );
}

const field = "rounded-lg border bg-card px-2 text-sm";

async function Settings({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { saved, error, profile, template, answer } = await searchParams;
  const [preferences, stages, kit] = await Promise.all([getPreferences(), listStagesWithCounts(), getKit()]);

  const openStages = stages.filter((stage) => !CLOSED_STAGES.includes(stage.name)).length;

  const hasMessage = Boolean(saved || error || profile || template || answer);

  return (
    <>
      <section className="flex flex-col gap-3 rounded-xl border bg-card p-5 text-sm shadow-xs">
        <h2 className="text-base font-semibold">Search preferences</h2>
        {saved && <p role="status">Saved. The next ingest run uses these.</p>}
        {/* The key drops old field values after a save. */}
        <form
          key={preferences.updatedAt}
          action={savePreferences.bind(null, preferences.id)}
          className="flex flex-col gap-3"
        >
          <Lines
            name="includeKeywords"
            label="Title keywords to include"
            hint="One per line. Empty means any title."
            values={preferences.includeKeywords}
          />
          <Lines
            name="excludeKeywords"
            label="Title keywords to exclude"
            hint="One per line."
            values={preferences.excludeKeywords}
          />
          <Checks
            name="seniorityLevels"
            label="Seniority"
            hint="None checked means any. Jobs that state no level are kept."
            options={LEVELS}
            values={preferences.seniorityLevels}
          />
          <Checks
            name="remoteRegions"
            label="Remote eligibility"
            hint="None checked means any."
            options={REGIONS}
            values={preferences.remoteRegions}
          />
          <Lines
            name="locations"
            label="Onsite or hybrid locations"
            hint="One per line. Used by the Indonesian sources, which aren't built yet."
            values={preferences.locations}
          />
          <label className="flex flex-col gap-1">
            Minimum monthly salary (IDR)
            <input
              name="minSalaryIdr"
              inputMode="numeric"
              pattern={SALARY_PATTERN}
              title="Whole rupiah, for example 8000000 or 8.000.000"
              maxLength={15}
              defaultValue={preferences.minSalaryIdr ?? ""}
              className={`${field} h-8`}
            />
            <span className="text-xs text-muted-foreground">Jobs that state no salary are kept.</span>
          </label>
          <Lines
            name="blockedCompanies"
            label="Blocked companies"
            hint="One per line. A company is blocked when its name has every word of an entry, so &quot;sekuritas&quot; catches any securities firm. Their jobs stay in the Feed with a warning, rank last and send no alerts."
            values={preferences.blockedCompanies}
          />
          <Checks
            name="enabledSources"
            label="Sources"
            hint="An unchecked source is not fetched."
            options={SOURCE_NAMES}
            values={preferences.enabledSources}
          />
          <Button type="submit" className="self-start">
            Save preferences
          </Button>
        </form>
      </section>

      <section className="flex flex-col gap-3 rounded-xl border bg-card p-5 text-sm shadow-xs">
        <h2 className="text-base font-semibold">Match profile</h2>
        <p className="text-xs text-muted-foreground">
          What the recommender scores jobs against. Skills and the work you want only: no name, email or
          phone. It is stored in the database.
        </p>
        {profile && <p role="status">Saved. Jobs are scored against it on the next run.</p>}
        <form
          key={`${profile ?? ""}${(preferences.matchSkills ?? []).join(",")}${preferences.matchSummary ?? ""}${preferences.experienceYears ?? ""}`}
          action={saveMatchProfile.bind(null, preferences.id)}
          className="flex flex-col gap-3"
        >
          <Lines
            name="matchSkills"
            label="Skills and tools"
            hint="One per line, for example Python, Django, PostgreSQL, Docker."
            values={preferences.matchSkills ?? []}
          />
          <label className="flex flex-col gap-1">
            The work you want, one line each
            <textarea
              name="matchSummary"
              rows={5}
              maxLength={MATCH_SUMMARY_MAX}
              defaultValue={preferences.matchSummary ?? ""}
              className={`${field} py-1`}
            />
            <span className="text-xs text-muted-foreground">
              One line per kind of work you want, for example &quot;Machine learning engineer: NLP, PyTorch&quot;.
              Each line is scored on its own and a job keeps its best match. Leave out what you don&apos;t want:
              a line like &quot;not accounting&quot; would attract accounting jobs, so use the exclude keywords above.
            </span>
          </label>
          <label className="flex flex-col gap-1">
            Your years of experience
            <input
              name="experienceYears"
              type="number"
              inputMode="numeric"
              min={0}
              max={MAX_EXPERIENCE}
              step={1}
              defaultValue={preferences.experienceYears ?? ""}
              className={`${field} h-8 w-32`}
            />
            <span className="text-xs text-muted-foreground">
              Jobs asking for more than this score lower. Put 0 if you are a fresh graduate; leave empty to
              ignore experience.
            </span>
          </label>
          <Button type="submit" className="self-start">
            Save match profile
          </Button>
        </form>
      </section>

      <section className="flex flex-col gap-3 rounded-xl border bg-card p-5 text-sm shadow-xs">
        <h2 className="text-base font-semibold">Cover letter template</h2>
        <p className="text-xs text-muted-foreground">
          Used for the email draft and the Fill from template button. Write {"{company}"}, {"{title}"} and{" "}
          {"{skills}"} where they belong. It is stored in the database, so keep contact details out of it
          if you share a screen.
        </p>
        {template && <p role="status">Saved.</p>}
        <form
          key={`${template ?? ""}${kit.template ?? ""}`}
          action={saveCoverLetterTemplate.bind(null, preferences.id)}
          className="flex flex-col gap-3"
        >
          <textarea
            name="template"
            aria-label="Cover letter template"
            rows={10}
            maxLength={TEMPLATE_MAX}
            defaultValue={kit.template ?? ""}
            className={`${field} py-1`}
          />
          <Button type="submit" className="self-start">
            Save template
          </Button>
        </form>
      </section>

      <section className="flex flex-col gap-3 rounded-xl border bg-card p-5 text-sm shadow-xs">
        <h2 className="text-base font-semibold">Saved answers</h2>
        <p className="text-xs text-muted-foreground">
          Answers application forms keep asking for. They show on each Board card with a Copy button. To
          change one, delete it and add it again.
        </p>
        {answer && <p role="status">Added.</p>}
        {kit.answers.length > 0 && (
          <ul className="flex flex-col divide-y rounded-lg border">
            {kit.answers.map((item) => (
              <li key={item.id} className="flex items-start justify-between gap-3 px-3 py-2">
                <div className="flex flex-col">
                  <span className="font-medium">{item.question}</span>
                  <span className="whitespace-pre-wrap text-muted-foreground">{item.answer}</span>
                </div>
                <form action={deleteAnswer.bind(null, item.id)}>
                  <Button type="submit" size="xs" variant="ghost">
                    Delete
                  </Button>
                </form>
              </li>
            ))}
          </ul>
        )}
        <form action={addAnswer} className="flex flex-col gap-2">
          <input name="question" aria-label="Question" placeholder="Question" required maxLength={QUESTION_MAX} className={`${field} h-8`} />
          <textarea name="answer" aria-label="Answer" placeholder="Answer" required rows={3} maxLength={ANSWER_MAX} className={`${field} py-1`} />
          <Button type="submit" className="self-start">
            Add answer
          </Button>
        </form>
      </section>

      <section className="flex flex-col gap-3 rounded-xl border bg-card p-5 text-sm shadow-xs">
        <h2 className="text-base font-semibold">Pipeline stages</h2>
        <p className="text-xs text-muted-foreground">
          Newly saved jobs go to the first stage that isn&apos;t closed. A stage can be deleted once it is
          empty.{" "}
          {CLOSED_STAGES.join(" and ")} are fixed: the daily digest skips them.
        </p>
        {error === "name" && (
          <p role="alert" className="text-destructive">
            Another stage already has that name.
          </p>
        )}
        <ol className="flex flex-col gap-1">
          {stages.map((stage, index) => {
            const fixed = CLOSED_STAGES.includes(stage.name);
            return (
              <li key={stage.id} className="flex items-center gap-1">
                <form action={renameStage.bind(null, stage.id)} className="flex min-w-0 flex-1 gap-1">
                  <input
                    key={stage.name}
                    name="name"
                    aria-label={`Name of stage ${stage.name}`}
                    defaultValue={stage.name}
                    readOnly={fixed}
                    required
                    maxLength={50}
                    className={`${field} min-w-0 flex-1 read-only:text-muted-foreground`}
                  />
                  <Button type="submit" variant="outline" disabled={fixed}>
                    Rename
                  </Button>
                </form>
                <span className="w-8 text-right text-muted-foreground" title="Applications">
                  {stage.applications}
                </span>
                <form action={moveStage.bind(null, stage.id, -1, hasMessage)}>
                  <Button type="submit" variant="ghost" disabled={index === 0} aria-label={`Move ${stage.name} up`}>
                    ↑
                  </Button>
                </form>
                <form action={moveStage.bind(null, stage.id, 1, hasMessage)}>
                  <Button
                    type="submit"
                    variant="ghost"
                    disabled={index === stages.length - 1}
                    aria-label={`Move ${stage.name} down`}
                  >
                    ↓
                  </Button>
                </form>
                <form action={deleteStage.bind(null, stage.id, hasMessage)}>
                  <Button
                    type="submit"
                    variant="ghost"
                    disabled={fixed || stage.applications > 0 || openStages === 1}
                    aria-label={`Delete ${stage.name}`}
                  >
                    Delete
                  </Button>
                </form>
              </li>
            );
          })}
        </ol>
        <form action={addStage} className="flex gap-1">
          <input
            name="name"
            aria-label="New stage name"
            placeholder="New stage"
            required
            maxLength={50}
            className={`${field} flex-1`}
          />
          <Button type="submit" variant="outline">
            Add stage
          </Button>
        </form>
      </section>
      <p className="text-xs text-muted-foreground">
        Looking for ingest status?{" "}
        <Link href="/health" className="underline underline-offset-2">
          Open the health page
        </Link>
        .
      </p>
    </>
  );
}

function Lines(props: { name: string; label: string; hint: string; values: string[] }) {
  return (
    <label className="flex flex-col gap-1">
      {props.label}
      <textarea name={props.name} rows={5} defaultValue={props.values.join("\n")} className={`${field} py-1`} />
      <span className="text-xs text-muted-foreground">{props.hint}</span>
    </label>
  );
}

function Checks(props: {
  name: string;
  label: string;
  hint: string;
  options: Record<string, string>;
  values: string[];
}) {
  return (
    <fieldset className="flex flex-col gap-1">
      <legend>{props.label}</legend>
      <div className="flex flex-wrap gap-3">
        {Object.entries(props.options).map(([value, label]) => (
          <label key={value} className="flex items-center gap-1">
            <input type="checkbox" name={props.name} value={value} defaultChecked={props.values.includes(value)} />
            {label}
          </label>
        ))}
      </div>
      <span className="text-xs text-muted-foreground">{props.hint}</span>
    </fieldset>
  );
}
