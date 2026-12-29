"use client";

import { useRef, useState, useTransition } from "react";

import { listingPrompt } from "@/app/board/actions";
import { CopyButton } from "@/components/copy-button";
import { Button } from "@/components/ui/button";

/** Makes a prompt for any AI chat; the reply is pasted into the cover letter box. */
export function AiPromptBox({ applicationId }: { applicationId: number }) {
  const box = useRef<HTMLTextAreaElement>(null);
  const [result, setResult] = useState<Awaited<ReturnType<typeof listingPrompt>>>();
  const [failed, setFailed] = useState(false);
  const [pending, start] = useTransition();
  return (
    <section className="flex flex-col gap-3 rounded-xl border bg-card p-5 text-sm shadow-xs">
      <h3 className="text-base font-semibold">Draft with AI</h3>
      <p className="text-xs text-muted-foreground">
        Copy the prompt into any AI chat, attach your CV there, then paste the letter into the cover letter box below
        and save.
      </p>
      {result === undefined ? (
        <Button
          type="button"
          variant="outline"
          className="min-h-11 self-start md:min-h-0"
          disabled={pending}
          onClick={() =>
            start(async () => {
              setFailed(false);
              try {
                setResult(await listingPrompt(applicationId));
              } catch {
                setFailed(true);
              }
            })
          }
        >
          {pending ? "Reading the listing…" : "Make prompt"}
        </Button>
      ) : (
        <>
          {!result.full && (
            <p className="text-xs text-amber-700 dark:text-amber-400">
              ⚠ The full listing could not be read. Paste it between the listing tags before copying.
            </p>
          )}
          <textarea
            ref={box}
            aria-label="Prompt"
            rows={10}
            defaultValue={result.prompt}
            className="rounded-lg border bg-card px-2 py-1 text-xs"
          />
          <CopyButton text={() => box.current?.value ?? ""} label="Copy prompt" />
        </>
      )}
      {failed && <p className="text-xs text-destructive">Could not make the prompt. Try again.</p>}
    </section>
  );
}
