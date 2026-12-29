"use client";

import { reportOpen } from "@/lib/open-beacon";

/** The original listing's link (some sources require it to be followable) that also reports the click. */
export function JobLink({
  href,
  jobId,
  children,
  className = "underline-offset-2 hover:underline",
}: {
  href: string;
  jobId: number;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={className}
      data-act="open"
      onClick={() => reportOpen(jobId)}
      // Fires for the right button too, which only opens a menu.
      onAuxClick={(event) => {
        if (event.button === 1) reportOpen(jobId);
      }}
    >
      {children}
    </a>
  );
}
