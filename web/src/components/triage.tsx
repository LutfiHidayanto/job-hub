"use client";

import { useEffect, useRef, useState } from "react";

import {
  applyToJob,
  dismissJob,
  saveJob,
  setCvVersion,
  undoApply,
  undoDismiss,
  undoSave,
  type ApplyResult,
} from "@/app/actions";
import { Pill } from "@/components/pill";
import { Button } from "@/components/ui/button";
import { safeListingUrl } from "@/lib/apply";
import { keyAction, moveIndex, type KeyAction } from "@/lib/triage-keys";

type Done =
  | { kind: "save" | "dismiss"; jobId: number; title: string }
  | { kind: "apply"; jobId: number; title: string; result: ApplyResult; cvVersions: string[] }
  | { kind: "error"; message: string };
const UNDO_SECONDS = 8;
const APPLY_SECONDS = 25;

function announce(done: Done): void {
  window.dispatchEvent(new CustomEvent<Done>("triage", { detail: done }));
}

/** Save and Dismiss for one job; each tells the toast so it can offer Undo. `large` is for phones. */
export function SaveDismiss({
  job,
  large = false,
}: {
  job: { id: number; title: string; feedStatus: string };
  large?: boolean;
}) {
  if (job.feedStatus === "saved") return <Pill tone="accent">Saved</Pill>;
  const size = "default";
  const look = large ? "h-11 px-4 text-sm" : "h-11 px-3 text-sm md:h-8";
  return (
    <>
      <form
        action={async () => {
          await saveJob(job.id);
          announce({ kind: "save", jobId: job.id, title: job.title });
        }}
      >
        <Button type="submit" size={size} variant="outline" className={look} data-act="save">
          Save
        </Button>
      </form>
      <form
        action={async () => {
          await dismissJob(job.id);
          announce({ kind: "dismiss", jobId: job.id, title: job.title });
        }}
      >
        <Button type="submit" size={size} variant="ghost" className={look} data-act="dismiss">
          Dismiss
        </Button>
      </form>
    </>
  );
}

/**
 * Opens the original listing and marks the job Applied. The tab opens first, inside the click, so
 * the browser's popup blocker allows it; nothing is submitted or sent for you.
 */
export function ApplyButton({
  job,
  cvVersions = [],
  large = false,
  openUrl,
  label = "Apply",
  variant = "default",
}: {
  job: { id: number; title: string; applyUrl: string };
  cvVersions?: string[];
  large?: boolean;
  /** Opened instead of the listing, for example a ready email draft. */
  openUrl?: string;
  label?: string;
  variant?: "default" | "outline";
}) {
  const look = large ? "h-11 px-4 text-sm" : "h-11 px-3 text-sm md:h-8";
  const busy = useRef(false);
  return (
    <form
      action={async () => {
        // A double click or a repeated key must not apply twice.
        if (busy.current) return;
        busy.current = true;
        try {
          const url = safeListingUrl(openUrl ?? job.applyUrl);
          if (url) window.open(url, "_blank", "noopener,noreferrer");
          const result = await applyToJob(job.id);
          announce({ kind: "apply", jobId: job.id, title: job.title, result, cvVersions });
        } catch {
          announce({ kind: "error", message: `Could not track "${job.title}" as Applied. Try again.` });
        } finally {
          busy.current = false;
        }
      }}
    >
      <Button
        type="submit"
        size="default"
        variant={variant}
        className={look}
        data-act="apply"
        title={
          openUrl
            ? "Opens a ready email draft and marks the job Applied. You attach your CV and press Send."
            : "Opens the listing and marks it Applied. You still submit it yourself."
        }
      >
        {label}
      </Button>
    </form>
  );
}

/** "Saved. Undo" for a few seconds after a Save or Dismiss. Lives in the layout. */
export function UndoToast() {
  const [done, setDone] = useState<Done | null>(null);
  const [failed, setFailed] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    function onTriage(event: Event) {
      const next = (event as CustomEvent<Done>).detail;
      clearTimeout(timer.current);
      setFailed(false);
      setDone(next);
      timer.current = setTimeout(() => setDone(null), (next.kind === "apply" ? APPLY_SECONDS : UNDO_SECONDS) * 1000);
    }
    window.addEventListener("triage", onTriage);
    return () => {
      window.removeEventListener("triage", onTriage);
      clearTimeout(timer.current);
    };
  }, []);

  if (!done) return null;

  async function undo() {
    if (!done || done.kind === "error") return;
    clearTimeout(timer.current);
    try {
      if (done.kind === "apply") await undoApply(done.jobId, done.result.movedTo, done.result.previous, done.result.eventIds);
      else if (done.kind === "save") await undoSave(done.jobId);
      else await undoDismiss(done.jobId);
      // Another job may have been saved or dismissed meanwhile; its toast stays.
      setDone((now) => (now === done ? null : now));
    } catch {
      setFailed(true);
      timer.current = setTimeout(() => setFailed(false), UNDO_SECONDS * 1000);
    }
  }

  const message =
    done.kind === "error"
      ? done.message
      : done.kind === "apply"
      ? done.result.changed
        ? `Marked ${done.result.stage}: ${done.title}`
        : `Already past ${done.result.stage}: ${done.title}`
      : `${done.kind === "save" ? "Saved" : "Dismissed"}: ${done.title}`;
  return (
    <div
      role="status"
      className="fixed bottom-20 left-1/2 z-30 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 flex-col gap-2 rounded-lg border bg-background px-4 py-2 text-sm shadow-lg md:bottom-4"
    >
      <div className="flex items-center gap-3">
        <span className="truncate">{failed ? "Undo failed, try again" : message}</span>
        {done.kind !== "error" && (done.kind !== "apply" || done.result.changed) && (
          <button
            type="button"
            data-act="undo"
            className="min-h-11 font-medium underline underline-offset-2 md:min-h-0"
            onClick={undo}
          >
            Undo
          </button>
        )}
      </div>
      {done.kind === "apply" && done.result.changed && (
        <CvField
          key={done.jobId}
          jobId={done.jobId}
          versions={done.cvVersions}
          onFocus={() => clearTimeout(timer.current)}
          onBlur={() => {
            clearTimeout(timer.current);
            timer.current = setTimeout(() => setDone(null), UNDO_SECONDS * 1000);
          }}
        />
      )}
    </div>
  );
}

/** Which CV you sent; optional, and it fills in the Board card's CV version. */
function CvField({
  jobId,
  versions,
  onFocus,
  onBlur,
}: {
  jobId: number;
  versions: string[];
  onFocus: () => void;
  onBlur: () => void;
}) {
  const [value, setValue] = useState("");
  const [saved, setSaved] = useState(false);
  const list = `cv-versions-${jobId}`;
  return (
    <form
      className="flex items-center gap-2"
      action={async () => {
        try {
          setSaved(await setCvVersion(jobId, value));
        } catch {
          setSaved(false);
        }
      }}
    >
      <input
        list={list}
        value={value}
        maxLength={200}
        placeholder="CV version sent (optional)"
        aria-label="CV version sent"
        onFocus={onFocus}
        onBlur={onBlur}
        onChange={(event) => {
          setValue(event.target.value);
          setSaved(false);
        }}
        className="h-11 min-w-0 flex-1 rounded-md border bg-background px-2 text-sm md:h-8"
      />
      <datalist id={list}>
        {versions.map((version) => (
          <option key={version} value={version} />
        ))}
      </datalist>
      <Button type="submit" size="xs" variant="outline" className="h-11 md:h-6" disabled={!value.trim()}>
        {saved ? "Saved" : "Save"}
      </Button>
    </form>
  );
}

const HELP: [string, string][] = [
  ["j / k", "next / previous job"],
  ["s", "save"],
  ["a", "open the listing and mark it Applied"],
  ["d", "dismiss"],
  ["b", "block or unblock the company"],
  ["o", "open the original listing"],
  ["Enter", "open the job's details"],
  ["z", "undo the last save, dismiss or apply"],
  ["?", "show or hide this help"],
];

const rows = () =>
  [...document.querySelectorAll<HTMLElement>("[data-job-row]")].filter((row) => row.getClientRects().length > 0);

/** Keyboard triage for the Feed: j/k move a highlight, the other keys click that row's own buttons. */
export function FeedKeys() {
  const [help, setHelp] = useState(false);
  const activeId = useRef<string | null>(null);
  const lastIndex = useRef(-1);

  useEffect(() => {
    function show(row: HTMLElement | undefined) {
      for (const other of document.querySelectorAll("[data-job-row][data-active]")) other.removeAttribute("data-active");
      if (!row) return;
      row.setAttribute("data-active", "true");
      activeId.current = row.dataset.jobId ?? null;
      row.scrollIntoView({ block: "nearest" });
    }

    function current(list: HTMLElement[]): number {
      const at = list.findIndex((row) => row.dataset.jobId === activeId.current);
      // The active row left the list (saved, dismissed): stay at the same place.
      return at >= 0 ? at : -1;
    }

    function click(row: HTMLElement | undefined, act: string) {
      row?.querySelector<HTMLElement>(`[data-act="${act}"]`)?.click();
    }

    function onKey(event: KeyboardEvent) {
      const action: KeyAction | null = keyAction({
        key: event.key,
        ctrlKey: event.ctrlKey,
        metaKey: event.metaKey,
        altKey: event.altKey,
        target: event.target as HTMLElement | null,
      });
      if (!action) return;
      // A held key would repeat Save or Dismiss on the next row.
      if (event.repeat && action !== "next" && action !== "prev") return;
      if (action === "help") return setHelp((open) => !open);
      if (action === "close") return setHelp(false);
      if (action === "undo") {
        document.querySelector<HTMLElement>('[data-act="undo"]')?.click();
        return;
      }
      const list = rows();
      const at = current(list);
      if (action === "next" || action === "prev") {
        event.preventDefault();
        const to = moveIndex(list.length, at, action === "next" ? 1 : -1);
        lastIndex.current = to;
        return show(list[to]);
      }
      if (at < 0) return;
      event.preventDefault();
      lastIndex.current = at;
      click(list[at], action);
    }

    // A row that was dismissed or saved is gone after the refresh: move the highlight along.
    const observer = new MutationObserver(() => {
      const list = rows();
      if (list.length && !list.some((row) => row.dataset.jobId === activeId.current) && activeId.current) {
        const to = Math.min(Math.max(lastIndex.current, 0), list.length - 1);
        show(list[to]);
      }
    });
    observer.observe(document.querySelector("main") ?? document.body, { childList: true, subtree: true });
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      observer.disconnect();
    };
  }, []);

  if (!help) return null;
  return (
    <div
      role="dialog"
      aria-label="Keyboard shortcuts"
      className="fixed right-4 bottom-4 z-30 hidden w-72 rounded-lg border bg-background p-4 text-sm shadow-lg md:block"
    >
      <h2 className="mb-2 font-semibold">Keyboard shortcuts</h2>
      <dl className="grid grid-cols-[max-content_1fr] gap-x-3 gap-y-1">
        {HELP.map(([keys, what]) => (
          <div key={keys} className="contents">
            <dt className="font-mono text-xs">{keys}</dt>
            <dd className="text-muted-foreground">{what}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
