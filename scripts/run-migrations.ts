/**
 * Applies pending Drizzle SQL migrations from `drizzle/migrations`.
 *
 * Flow:
 * 1. Optional `SKIP_DB_MIGRATE_ON_BUILD=1` — exit without work (CI / image builds).
 * 2. `bootstrapRuntimeSecrets()` — same AWS SM / JSON bootstrap as `instrumentation.ts`.
 * 3. If `DATABASE_URL` is still empty, log and exit 0 (e.g. `next build` without DB env).
 * 4. Otherwise open a short-lived `postgres` client and run `drizzle-orm` `migrate()`.
 *
 * Invoked by: npm `prebuild` (before `next build`), `npm run db:migrate`, and
 * `scripts/drizzle-with-sm.sh migrate` (after that script sets `DATABASE_URL`).
 */
import path from "node:path"

import { drizzle } from "drizzle-orm/postgres-js"
import { migrate } from "drizzle-orm/postgres-js/migrator"
import postgres from "postgres"

import { bootstrapRuntimeSecrets } from "@/server/secrets/bootstrap-runtime-env"
import { loadLocalEnvForCli } from "./lib/load-local-env"

const MIGRATIONS_FOLDER = path.join(process.cwd(), "drizzle", "migrations")

function migrationClientOptions(url: string) {
  if (url.includes("rds.amazonaws.com") || process.env.DATABASE_SSL === "require") {
    return { max: 1, prepare: false, ssl: "require" as const }
  }
  return { max: 1, prepare: false as const }
}

async function main() {
  if (process.env.SKIP_DB_MIGRATE_ON_BUILD === "1") {
    // eslint-disable-next-line no-console -- CLI / build log
    console.log("[onenexium] SKIP_DB_MIGRATE_ON_BUILD=1 — skipping DB migrations.")
    return
  }

  loadLocalEnvForCli()
  await bootstrapRuntimeSecrets()

  const url = process.env.DATABASE_URL?.trim()
  if (!url) {
    // eslint-disable-next-line no-console -- CLI / build log
    console.warn(
      "[onenexium] DATABASE_URL is not set after bootstrap — skipping DB migrations.",
    )
    return
  }

  const sql = postgres(url, migrationClientOptions(url))
  try {
    const db = drizzle(sql)
    // eslint-disable-next-line no-console -- CLI / build log
    console.log("[onenexium] Applying Drizzle migrations from", MIGRATIONS_FOLDER)
    await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER })
    // eslint-disable-next-line no-console -- CLI / build log
    console.log("[onenexium] Drizzle migrations are up to date.")
  } finally {
    await sql.end({ timeout: 10 })
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
