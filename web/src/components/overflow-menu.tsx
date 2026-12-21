"use client";

import { MoreHorizontal } from "lucide-react";
import { useEffect, useRef } from "react";

/**
 * A "more actions" menu on a native <details>, closed by a click elsewhere or Escape. The menu's
 * items stay in the page when it is closed, so keyboard shortcuts can still click them.
 */
export function OverflowMenu({ label = "More actions", children }: { label?: string; children: React.ReactNode }) {
  const menu = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    function close(event: Event) {
      const open = menu.current;
      if (!open?.open) return;
      if (event instanceof KeyboardEvent) {
        if (event.key !== "Escape") return;
        open.open = false;
        open.querySelector("summary")?.focus();
        return;
      }
      // A click outside closes it; so does choosing an item inside it.
      const target = event.target as Element;
      if (!open.contains(target) || target.closest("button, a")) open.open = false;
    }
    document.addEventListener("click", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("click", close);
      document.removeEventListener("keydown", close);
    };
  }, []);
  return (
    <details ref={menu} className="relative">
      <summary
        aria-label={label}
        className="grid size-11 cursor-pointer list-none place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground md:size-8 [&::-webkit-details-marker]:hidden"
      >
        <MoreHorizontal className="size-4" aria-hidden />
      </summary>
      <div className="absolute right-0 z-10 mt-1 w-48 rounded-lg border bg-popover p-1 text-popover-foreground shadow-md">
        {children}
      </div>
    </details>
  );
}
