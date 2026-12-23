"use client";

import { CalendarCheck, ChartBar, Columns3, FileText, ListFilter, Plus, Settings } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { logout } from "@/app/login/actions";
import { ThemeToggle } from "@/components/theme-toggle";
import { isActive } from "@/lib/nav";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/today", label: "Today", Icon: CalendarCheck },
  { href: "/", label: "Feed", Icon: ListFilter },
  { href: "/board", label: "Board", Icon: Columns3 },
  // The phone bar is full; Today links here instead.
  { href: "/insights", label: "Insights", Icon: ChartBar, desktopOnly: true },
  { href: "/add", label: "Add", Icon: Plus },
  { href: "/documents", label: "Documents", Icon: FileText },
  { href: "/settings", label: "Settings", Icon: Settings },
];

export function Nav() {
  const pathname = usePathname();
  return (
    <>
      <header className="sticky top-0 z-20 border-b bg-background/85 backdrop-blur">
        <div className="mx-auto flex h-14 w-full max-w-6xl items-center gap-6 px-4 md:px-6">
          <Link href="/today" className="flex items-center gap-2 font-semibold tracking-tight">
            <span
              aria-hidden
              className="grid size-7 place-items-center rounded-lg bg-primary text-sm font-bold text-primary-foreground"
            >
              J
            </span>
            Job Hub
          </Link>
          <nav aria-label="Primary" className="hidden items-center gap-1 md:flex">
            {LINKS.map(({ href, label }) => (
              <Link
                key={href}
                href={href}
                aria-current={isActive(pathname, href) ? "page" : undefined}
                className="rounded-md px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground aria-[current=page]:bg-primary/10 aria-[current=page]:font-medium aria-[current=page]:text-primary"
              >
                {label}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-3">
            <ThemeToggle />
            <form action={logout}>
              <button
                type="submit"
                className="min-h-11 text-sm text-muted-foreground hover:text-foreground md:min-h-0"
              >
                Sign out
              </button>
            </form>
          </div>
        </div>
      </header>
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-20 flex border-t bg-background/95 backdrop-blur md:hidden"
      >
        {LINKS.filter((link) => !link.desktopOnly).map(({ href, label, Icon }) => (
          <Link
            key={href}
            href={href}
            aria-current={isActive(pathname, href) ? "page" : undefined}
            className={cn(
              "flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] text-muted-foreground",
              "aria-[current=page]:font-medium aria-[current=page]:text-primary",
            )}
          >
            <Icon className="size-5" aria-hidden />
            {label}
          </Link>
        ))}
      </nav>
    </>
  );
}
