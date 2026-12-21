"use client";

import { useRef } from "react";

/** The application's cover letter, with a button that fills it from the Settings template. */
export function CoverLetterBox({ defaultValue, filled }: { defaultValue: string; filled: string | null }) {
  const box = useRef<HTMLTextAreaElement>(null);
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor="coverLetter">Cover letter</label>
      <textarea
        id="coverLetter"
        ref={box}
        name="coverLetter"
        rows={10}
        maxLength={10_000}
        defaultValue={defaultValue}
        className="rounded-md border bg-background px-2 py-1 text-sm"
      />
      <div className="flex flex-wrap items-center gap-3">
        {filled === null ? (
          <span className="text-xs text-muted-foreground">
            No template yet: add one in Settings, then fill it from here.
          </span>
        ) : (
          <button
            type="button"
            className="min-h-11 text-xs underline underline-offset-2 md:min-h-0"
            onClick={() => {
              const current = box.current;
              if (!current) return;
              if (current.value.trim() && !confirm("Replace the cover letter with the template?")) return;
              current.value = filled;
            }}
          >
            Fill from template
          </button>
        )}
        <button
          type="button"
          className="min-h-11 text-xs underline underline-offset-2 md:min-h-0"
          onClick={async () => {
            if (box.current) await navigator.clipboard.writeText(box.current.value).catch(() => {});
          }}
        >
          Copy
        </button>
      </div>
    </div>
  );
}
