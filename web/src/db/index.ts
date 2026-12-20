import { neon } from "@neondatabase/serverless";
import { drizzle, type NeonHttpDatabase } from "drizzle-orm/neon-http";

let db: NeonHttpDatabase | undefined;

/** Created on first use, so builds and tests don't need DATABASE_URL. */
export function getDb(): NeonHttpDatabase {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  return (db ??= drizzle(neon(url)));
}
