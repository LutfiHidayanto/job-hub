import { existsSync } from "node:fs";
import { defineConfig } from "drizzle-kit";

// Pull only: Alembic (../ingest) owns the schema. Never push, generate or migrate.
if (existsSync(".env.local")) process.loadEnvFile(".env.local");

export default defineConfig({
  dialect: "postgresql",
  out: "./src/db",
  dbCredentials: { url: process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL! },
  schemaFilter: ["public"],
  tablesFilter: ["!alembic_version"],
});
