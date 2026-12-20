import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { Nav } from "@/components/nav";
import { OriginalLink } from "@/components/original-link";
import { Button } from "@/components/ui/button";
import { getApplication, listStages } from "@/lib/board";
import { SOURCE_NAMES } from "@/lib/feed";
import { MAX_DATE, MIN_DATE } from "@/lib/form";

import { updateApplication } from "../actions";

export default function ApplicationPage({ params }: PageProps<"/board/[id]">) {
  return (
    <main className="flex w-full max-w-2xl flex-col gap-3 p-4">
      <Nav />
      <Suspense fallback={<p className="text-sm text-muted-foreground">Loading application…</p>}>
        <Detail params={params} />
      </Suspense>
    </main>
  );
}

const field = "h-8 rounded-md border bg-background px-2 text-sm";

async function Detail({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id < 1 || id > 2 ** 31 - 1) notFound();
  const [application, stages] = await Promise.all([getApplication(id), listStages()]);
  if (!application) notFound();

  return (
    <>
      <div>
        <h2 className="font-semibold">{application.title}</h2>
        <p className="text-sm text-muted-foreground">
          {application.company} ·{" "}
          <OriginalLink href={application.applyUrl}>
            {SOURCE_NAMES[application.source] ?? application.source}
          </OriginalLink>
        </p>
      </div>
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
            className="rounded-md border bg-background px-2 py-1"
          />
        </label>
        <div className="flex items-center gap-3">
          <Button type="submit">Save</Button>
          <Link href="/board" className="underline">
            Cancel
          </Link>
        </div>
      </form>
    </>
  );
}
