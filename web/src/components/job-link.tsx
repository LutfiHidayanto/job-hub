"use client";

import { reportOpen } from "@/lib/open-beacon";

/** The original listing's link (some sources require it to be followable) that also reports the click. */
export function JobLink({ href, jobId, children }: { href: string; jobId: number; children: React.ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="underline-offset-2 hover:underline"
      onClick={() => reportOpen(jobId)}
      onAuxClick={() => reportOpen(jobId)}
    >
      {children}
    </a>
  );
}
