/** Counts password attempts in the database, since Vercel instances share no memory. */

import { createHmac } from "node:crypto";

import { eq, gte, lt, sql } from "drizzle-orm";

import { getDb } from "@/db";
import { loginAttempts } from "@/db/schema";

// Per address only: a limit shared by everyone would let a stranger lock the owner out.
const MAX_PER_CLIENT = 10;

const windowStart = sql`now() - interval '15 minutes'`;

/** An IPv6 user holds a whole /64, so only that part counts. */
function network(address: string): string {
  const mapped = /^::ffff:([\d.]+)$/.exec(address);
  if (mapped) return mapped[1];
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
  const address = headers.get("x-real-ip") || headers.get("x-forwarded-for")?.split(",")[0] || "";
  // Keyed, or the address could be found by hashing every possible one.
  return createHmac("sha256", process.env.SESSION_SECRET ?? "")
    .update(network(address.trim().toLowerCase()))
    .digest("hex");
}

/** Records this attempt and says whether the password may be checked. */
export async function recordAttempt(client: string): Promise<boolean> {
  const db = getDb();
  // Written before counting, so parallel attempts can't all slip under the limit.
  const [, [attempt]] = await db.batch([
    db.delete(loginAttempts).where(lt(loginAttempts.attemptedAt, windowStart)),
    db.insert(loginAttempts).values({ client }).returning({ id: loginAttempts.id }),
  ]);
  const [{ own }] = await db
    .select({ own: sql`count(*) filter (where ${loginAttempts.client} = ${client})`.mapWith(Number) })
    .from(loginAttempts)
    .where(gte(loginAttempts.attemptedAt, windowStart));
  if (own <= MAX_PER_CLIENT) return true;
  // Refused attempts aren't kept, so the block ends 15 minutes after the tenth.
  await db.delete(loginAttempts).where(eq(loginAttempts.id, attempt.id));
  return false;
}

/**
 * True once per lockout for an address, and at most 3 times in all per 15 minutes, so an
 * attack from many addresses can't flood the channel. Two blocked attempts arriving at the
 * same instant can both pass.
 */
export async function shouldAlertBlock(client: string): Promise<boolean> {
  const marker = `blocked:${client}`;
  const { rows } = await getDb().execute(
    sql`insert into ${loginAttempts} (client)
      select ${marker} where not exists (
        select 1 from ${loginAttempts} where client = ${marker} and attempted_at >= ${windowStart})
        and (select count(*) from ${loginAttempts} where client like 'blocked:%' and attempted_at >= ${windowStart}) < 3
      returning id`,
  );
  return rows.length > 0;
}

export async function clearAttempts(client: string): Promise<void> {
  await getDb().delete(loginAttempts).where(eq(loginAttempts.client, client));
}
