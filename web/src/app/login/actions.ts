"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";

import { checkPassword, createSession, SESSION_COOKIE, SESSION_SECONDS } from "@/lib/auth";
import { clearAttempts, clientKey, recordAttempt } from "@/lib/login-limit";

export async function login(_error: string | undefined, form: FormData): Promise<string> {
  const client = clientKey(await headers());
  // Before the password check, so a blocked guess learns nothing.
  if (!(await recordAttempt(client))) return "Too many attempts. Try again in 15 minutes.";
  if (!checkPassword(String(form.get("password") ?? ""))) {
    // Slows down guessing a little; a long password is the real protection.
    await new Promise((resolve) => setTimeout(resolve, 500));
    return "Wrong password.";
  }
  await clearAttempts(client);
  (await cookies()).set(SESSION_COOKIE, createSession(), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_SECONDS,
  });
  redirect("/");
}

export async function logout(): Promise<void> {
  // No session check: it only removes this browser's own cookie.
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/login");
}
