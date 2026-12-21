"use client";

import { useEffect, useRef, useState } from "react";

import { dismissJob, saveJob, undoDismiss, undoSave } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { keyAction, moveIndex, type KeyAction } from "@/lib/triage-keys";

type Done = { kind: "save" | "dismiss"; jobId: number; title: string };
const UNDO_SECONDS = 8;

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
  if (job.feedStatus === "saved") return <span className="self-center text-xs font-medium">Saved</span>;
  const size = large ? "default" : "xs";
  const look = large ? "h-11 px-4 text-sm" : undefined;
  return (
    <>
      <form
        action={async () => {
          await saveJob(job.id);
          announce({ kind: "save", jobId: job.id, title: job.title });
        }}
      >
        <Button type="submit" size={size} className={look} data-act="save">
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

/** "Saved. Undo" for a few seconds after a Save or Dismiss. Lives in the layout. */
export function UndoToast() {
  const [done, setDone] = useState<Done | null>(null);
  const [failed, setFailed] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    function onTriage(event: Event) {
      clearTimeout(timer.current);
      setFailed(false);
      setDone((event as CustomEvent<Done>).detail);
      timer.current = setTimeout(() => setDone(null), UNDO_SECONDS * 1000);
    }
    window.addEventListener("triage", onTriage);
    return () => {
      window.removeEventListener("triage", onTriage);
      clearTimeout(timer.current);
    };
  }, []);

  if (!done) return null;
  const verb = done.kind === "save" ? "Saved" : "Dismissed";
  return (
    <div
      role="status"
      className="fixed bottom-20 left-1/2 z-30 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-3 rounded-lg border bg-background px-4 py-2 text-sm shadow-lg md:bottom-4"
    >
      <span className="truncate">
        {failed ? "Undo failed, try again" : `${verb}: ${done.title}`}
      </span>
      <button
        type="button"
        data-act="undo"
        className="min-h-11 font-medium underline underline-offset-2 md:min-h-0"
        onClick={async () => {
          clearTimeout(timer.current);
          try {
            await (done.kind === "save" ? undoSave : undoDismiss)(done.jobId);
            setDone(null);
          } catch {
            setFailed(true);
            timer.current = setTimeout(() => setFailed(false), UNDO_SECONDS * 1000);
          }
        }}
      >
        Undo
      </button>
    </div>
  );
}

const HELP: [string, string][] = [
  ["j / k", "next / previous job"],
  ["s", "save"],
  ["d", "dismiss"],
  ["b", "block or unblock the company"],
  ["o", "open the original listing"],
  ["Enter", "open the job's details"],
  ["z", "undo the last save or dismiss"],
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
