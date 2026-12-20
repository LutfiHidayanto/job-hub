"use client";

import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { login } from "./actions";

export default function LoginPage() {
  const [error, action, pending] = useActionState(login, undefined);

  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <form action={action} className="flex w-full max-w-xs flex-col gap-3">
        <h1 className="text-xl font-semibold">Job Hub</h1>
        <label htmlFor="password" className="text-sm">
          Password
        </label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          autoFocus
          className="h-9 rounded-md border bg-background px-3 text-sm"
        />
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <Button type="submit" disabled={pending}>
          Sign in
        </Button>
      </form>
    </main>
  );
}
