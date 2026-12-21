import { blockCompany, unblockCompany } from "@/app/actions";

/** What a Feed row needs from a job. */
type JobBits = {
  id: number;
  blocked: boolean;
  matchReasons: string[] | null;
  restrictionNote: string | null;
};

/** The matched skills and any country or timezone limit. */
export function JobWarnings({ job }: { job: Pick<JobBits, "matchReasons" | "restrictionNote"> }) {
  return (
    <>
      {job.matchReasons && job.matchReasons.length > 0 && (
        <p className="text-xs text-muted-foreground">Matches: {job.matchReasons.join(", ")}</p>
      )}
      {job.restrictionNote && (
        <p className="text-xs text-amber-700 dark:text-amber-400">⚠ {job.restrictionNote}</p>
      )}
    </>
  );
}

/** A menu item that blocks (or unblocks) the job's company. Keep `data-act="block"`: the `b` key clicks it. */
export function BlockToggle({ job }: { job: Pick<JobBits, "id" | "blocked"> }) {
  return (
    <form action={(job.blocked ? unblockCompany : blockCompany).bind(null, job.id)}>
      <button
        type="submit"
        data-act="block"
        className="flex min-h-11 w-full items-center rounded-md px-3 text-left text-sm hover:bg-muted md:min-h-9"
        title={
          job.blocked
            ? "Removes the matching entries from the blocked list in Settings"
            : "Adds this company to the blocked list in Settings"
        }
      >
        {job.blocked ? "Unblock company" : "Block company"}
      </button>
    </form>
  );
}
