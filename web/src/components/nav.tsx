import Link from "next/link";

import { logout } from "@/app/login/actions";
import { ThemeToggle } from "@/components/theme-toggle";

const LINKS = [
  { href: "/", label: "Feed" },
  { href: "/board", label: "Board" },
  { href: "/add", label: "Add" },
  { href: "/documents", label: "Documents" },
  { href: "/health", label: "Health" },
  { href: "/settings", label: "Settings" },
];

// The phone bar has room for five; Health stays in the header menu on desktop only.
const PHONE_LINKS = LINKS.filter((link) => link.href !== "/health");

export function Nav() {
  return (
    <>
      <header className="flex items-center gap-4">
        <h1 className="text-xl font-semibold">Job Hub</h1>
        <nav className="hidden gap-3 text-sm underline-offset-4 md:flex">
          {LINKS.map((link) => (
            <Link key={link.href} href={link.href} className="hover:underline">
              {link.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-3">
          <ThemeToggle />
          <form action={logout}>
            <button type="submit" className="min-h-11 text-sm text-muted-foreground hover:underline md:min-h-0">
              Sign out
            </button>
          </form>
        </div>
      </header>
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-20 flex border-t bg-background md:hidden"
      >
        {PHONE_LINKS.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className="flex min-h-14 flex-1 items-center justify-center text-xs hover:bg-muted"
          >
            {link.label}
          </Link>
        ))}
      </nav>
    </>
  );
}
