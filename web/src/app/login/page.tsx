"use client";

import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { login } from "./actions";

export default function LoginPage() {
  const [error, action, pending] = useActionState(login, undefined);

  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <form action={action} className="flex w-full max-w-sm flex-col gap-4 rounded-2xl border bg-card p-8 shadow-sm">
        <div className="flex items-center gap-3">
          <span
            aria-hidden
            className="grid size-10 place-items-center rounded-xl bg-primary text-lg font-bold text-primary-foreground"
          >
            J
          </span>
          <div>
            <h1 className="text-xl font-semibold tracking-tight">Job Hub</h1>
            <p className="text-sm text-muted-foreground">Sign in to continue</p>
          </div>
        </div>
        <label htmlFor="password" className="text-sm font-medium">
          Password
        </label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          autoFocus
          className="h-11 rounded-lg border bg-card px-3 text-sm"
        />
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <Button type="submit" disabled={pending} className="h-11">
          Sign in
        </Button>
      </form>
    </main>
  );
}
