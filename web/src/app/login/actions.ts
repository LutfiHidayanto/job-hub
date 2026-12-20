"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { checkPassword, createSession, SESSION_COOKIE, SESSION_SECONDS } from "@/lib/auth";

export async function login(_error: string | undefined, form: FormData): Promise<string> {
  if (!checkPassword(String(form.get("password") ?? ""))) {
    // Slows down guessing a little; a long password is the real protection.
    await new Promise((resolve) => setTimeout(resolve, 500));
    return "Wrong password.";
  }
  (await cookies()).set(SESSION_COOKIE, createSession(), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_SECONDS,
  });
  redirect("/");
}
