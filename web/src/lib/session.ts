import { io } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { SESSION_COOKIE, verifySession } from "./auth";

/** Call first in every Server Action and data read: the proxy alone is not enough. */
export async function requireSession(): Promise<void> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  // verifySession reads the clock, which prerendering only allows after io().
  await io();
  if (!verifySession(token)) redirect("/login");
}
