import { Suspense } from "react";

import { Nav } from "@/components/nav";
import { cn } from "@/lib/utils";

const WIDTHS = { wide: "max-w-6xl", narrow: "max-w-3xl" };

/** The header, a centered page container and an optional title with a one-line subtitle. */
export function PageShell({
  width = "narrow",
  title,
  subtitle,
  actions,
  children,
}: {
  width?: keyof typeof WIDTHS;
  title?: string;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <>
      {/* usePathname needs a boundary; the placeholder keeps the header's height. */}
      <Suspense fallback={<div className="h-14 border-b" />}>
        <Nav />
      </Suspense>
      <main className={cn("mx-auto flex w-full flex-col gap-5 px-4 py-6 md:px-6", WIDTHS[width])}>
        {title && (
          <header className="flex flex-wrap items-end justify-between gap-3">
            <div className="flex flex-col gap-1">
              <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
              {subtitle && <p className="text-sm text-muted-foreground">{subtitle}</p>}
            </div>
            {actions}
          </header>
        )}
        {children}
      </main>
    </>
  );
}
