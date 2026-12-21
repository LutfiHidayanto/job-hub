import { CLOSED_STAGES } from "./preferences";
import { isExpired } from "./documents";

export type Stage = { id: number; name: string; position: number };

/** What to put back if the user undoes an Apply. Comes from the browser, so it is checked. */
export type Previous = { feedStatus: string; stageId: number | null; appliedAt: string | null };

const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

function isDate(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const m = DATE.exec(value);
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
}

export function checkPrevious(value: unknown, movedTo: number): value is Previous {
  if (!Number.isInteger(movedTo) || movedTo < 1) return false;
  if (typeof value !== "object" || value === null) return false;
  const { feedStatus, stageId, appliedAt } = value as Record<string, unknown>;
  if (feedStatus !== "new" && feedStatus !== "saved" && feedStatus !== "dismissed") return false;
  if (stageId !== null && !(Number.isInteger(stageId) && (stageId as number) >= 1)) return false;
  if (appliedAt !== null && !isDate(appliedAt)) return false;
  return true;
}

/** Today's date in Jakarta as YYYY-MM-DD (en-CA formats that way). */
export function todayJakarta(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(now);
}

/** The stage named "Applied", or the second open stage if it was renamed. */
function appliedStage(stages: Stage[]): Stage {
  const named = stages.find((s) => s.name === "Applied");
  if (named) return named;
  const open = stages.filter((s) => !CLOSED_STAGES.includes(s.name)).sort((a, b) => a.position - b.position);
  return open[1] ?? open[0] ?? stages[0];
}

export type ApplyPlan = {
  /** False when the application is already at or past Applied: nothing is written. */
  changed: boolean;
  stageId: number;
  appliedAt: string | null;
  hadApplication: boolean;
  /** A job that was not saved yet also gets a save event, like the Save button. */
  writeSave: boolean;
  previous: Previous;
};

export function planApply(input: {
  stages: Stage[];
  feedStatus: string;
  application: { stageId: number; appliedAt: string | null } | null;
  today: string;
}): ApplyPlan {
  const { stages, feedStatus, application, today } = input;
  const target = appliedStage(stages);
  const previous: Previous = {
    feedStatus,
    stageId: application?.stageId ?? null,
    appliedAt: application?.appliedAt ?? null,
  };
  const current = application ? stages.find((s) => s.id === application.stageId) : null;
  // An application that is further along, or closed, stays where it is.
  const changed = !application || !current || current.position < target.position;
  return {
    changed,
    stageId: target.id,
    appliedAt: application?.appliedAt ?? today,
    hadApplication: application !== null,
    writeSave: application === null,
    previous,
  };
}

type Doc = { docName: string; category: string; status: string; expiryDate: string | null };

/** Checklist documents the user should sort out before applying to a CPNS or BUMN job. */
export function pendingDocuments(docs: Doc[], now: Date, categories: string[]) {
  return docs
    .filter((doc) => categories.includes(doc.category))
    .flatMap((doc) => {
      if (isExpired(doc.expiryDate, now)) return [{ docName: doc.docName, reason: "expired" }];
      if (doc.status === "needs_update") return [{ docName: doc.docName, reason: "needs update" }];
      if (doc.status === "missing") return [{ docName: doc.docName, reason: "missing" }];
      return [];
    });
}

/** The listing URL if it is a plain web link; scraped URLs must not open javascript: and the like. */
export function safeListingUrl(value: string): string | null {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}

/** Event ids come back from the browser too: at most a couple of positive integers. */
export function checkEventIds(value: unknown): value is number[] {
  return (
    Array.isArray(value) &&
    value.length <= 4 &&
    value.every((id) => Number.isInteger(id) && id >= 1 && id <= 2 ** 31 - 1)
  );
}
