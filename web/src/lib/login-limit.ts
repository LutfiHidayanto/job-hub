/** Counts password attempts in the database, since Vercel instances share no memory. */

import { createHash } from "node:crypto";

import { count, eq, gte, lt, sql } from "drizzle-orm";

import { getDb } from "@/db";
import { loginAttempts } from "@/db/schema";

const MAX_PER_CLIENT = 10;
// Stops guessing spread over many addresses. Such an attack also locks the owner out.
const MAX_TOTAL = 100;

const windowStart = sql`now() - interval '15 minutes'`;

/** An IPv6 user holds a whole /64, so only that part counts. */
function network(address: string): string {
  if (!address.includes(":")) return address;
  const [head, tail] = address.split("::");
  const groups = head ? head.split(":") : [];
  if (tail !== undefined) {
    const end = tail ? tail.split(":") : [];
    while (groups.length + end.length < 8) groups.push("0");
    groups.push(...end);
  }
  return groups.slice(0, 4).join(":");
}

/** Vercel sets these headers itself; on another host a client could fake them. */
export function clientKey(headers: Headers): string {
  const address = headers.get("x-real-ip") ?? headers.get("x-forwarded-for")?.split(",")[0] ?? "";
  return createHash("sha256").update(network(address.trim().toLowerCase())).digest("hex");
}

export function isAllowed(own: number, total: number): boolean {
  return own <= MAX_PER_CLIENT && total <= MAX_TOTAL;
}

/** Records this attempt and says whether the password may be checked. */
export async function recordAttempt(client: string): Promise<boolean> {
  const db = getDb();
  // Written before counting, so parallel attempts can't all slip under the limit.
  const [, [attempt]] = await db.batch([
    db.delete(loginAttempts).where(lt(loginAttempts.attemptedAt, windowStart)),
    db.insert(loginAttempts).values({ client }).returning({ id: loginAttempts.id }),
  ]);
  const [{ own, total }] = await db
    .select({
      own: sql`count(*) filter (where ${loginAttempts.client} = ${client})`.mapWith(Number),
      total: count(),
    })
    .from(loginAttempts)
    .where(gte(loginAttempts.attemptedAt, windowStart));
  // A blocked address stops adding to the total, so it can't fill it alone.
  if (own > MAX_PER_CLIENT) await db.delete(loginAttempts).where(eq(loginAttempts.id, attempt.id));
  return isAllowed(own, total);
}

export async function clearAttempts(client: string): Promise<void> {
  await getDb().delete(loginAttempts).where(eq(loginAttempts.client, client));
}
