"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";

import { checkPassword, createSession, SESSION_COOKIE, SESSION_SECONDS } from "@/lib/auth";
import { blockedMessage, sendAlert, signInMessage } from "@/lib/alert";
import { clearAttempts, clientKey, recordAttempt, shouldAlertBlock } from "@/lib/login-limit";

export async function login(_error: string | undefined, form: FormData): Promise<string> {
  const requestHeaders = await headers();
  const userAgent = requestHeaders.get("user-agent");
  const client = clientKey(requestHeaders);
  // Before the password check, so a blocked guess learns nothing.
  let allowed: boolean;
  try {
    allowed = await recordAttempt(client);
  } catch (error) {
    console.error(error);
    return "Sign-in is unavailable right now. Check the database.";
  }
  if (!allowed) {
    // Once per lockout, and after the response, so Discord can't slow sign-in down.
    if (await shouldAlertBlock(client).catch((error) => {
        console.error(error);
        return false;
      })) after(() => sendAlert(blockedMessage(userAgent)));
    return "Too many attempts. Try again in 15 minutes.";
  }
  if (!checkPassword(String(form.get("password") ?? ""))) {
    // Slows down guessing a little; a long password is the real protection.
    await new Promise((resolve) => setTimeout(resolve, 500));
    return "Wrong password.";
  }
  await clearAttempts(client);
  after(() => sendAlert(signInMessage(userAgent)));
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
  // No session check: it only removes this browser's own cookie. A copied cookie stays
  // valid until APP_PASSWORD or SESSION_SECRET changes.
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/login");
}
