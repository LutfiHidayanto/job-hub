import Link from "next/link";

import { logout } from "@/app/login/actions";

export function Nav() {
  return (
    <header className="flex items-center gap-4">
      <h1 className="text-xl font-semibold">Job Hub</h1>
      <nav className="flex gap-3 text-sm underline-offset-4">
        <Link href="/" className="hover:underline">
          Feed
        </Link>
        <Link href="/board" className="hover:underline">
          Board
        </Link>
        <Link href="/add" className="hover:underline">
          Add
        </Link>
        <Link href="/documents" className="hover:underline">
          Documents
        </Link>
        <Link href="/health" className="hover:underline">
          Health
        </Link>
        <Link href="/settings" className="hover:underline">
          Settings
        </Link>
      </nav>
      <form action={logout} className="ml-auto">
        <button type="submit" className="text-sm text-muted-foreground hover:underline">
          Sign out
        </button>
      </form>
    </header>
  );
}
