import { blockCompany, unblockCompany } from "@/app/actions";

/** What the Feed row and the mobile card both need from a job. */
type JobBits = {
  id: number;
  feedStatus: string;
  blocked: boolean;
  matchReasons: string[] | null;
  restrictionNote: string | null;
};

/** The blocked tag, the matched skills and any country or timezone limit. */
export function JobWarnings({ job }: { job: JobBits }) {
  return (
    <>
      {job.blocked && (
        <div className="text-xs font-medium text-red-700 dark:text-red-400">⛔ Blocked company</div>
      )}
      {job.matchReasons && job.matchReasons.length > 0 && (
        <div className="text-xs text-muted-foreground">Matches: {job.matchReasons.join(", ")}</div>
      )}
      {job.restrictionNote && (
        <div className="text-xs text-amber-700 dark:text-amber-400">⚠ {job.restrictionNote}</div>
      )}
    </>
  );
}

export function BlockToggle({ job, large = false }: { job: Pick<JobBits, "id" | "blocked">; large?: boolean }) {
  return (
    <form action={(job.blocked ? unblockCompany : blockCompany).bind(null, job.id)}>
      <button
        type="submit"
        data-act="block"
        className={`text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground ${large ? "h-11 px-2" : ""}`}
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
