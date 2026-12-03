import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js"
import postgres from "postgres"

import * as schema from "./schema"

type Db = PostgresJsDatabase<typeof schema>

declare global {
  var __onenexium_postgres: ReturnType<typeof postgres> | undefined
  var __onenexium_drizzle: Db | undefined
  /** Fingerprint of `DATABASE_URL` the active pool was built with — detect SM/env updates. */
  var __onenexium_db_url: string | undefined
}

function parsePoolMax(): number {
  const raw = process.env.DATABASE_POOL_MAX?.trim()
  if (!raw) return 10
  const n = Number.parseInt(raw, 10)
  if (Number.isFinite(n) && n >= 1 && n <= 100) return n
  return 10
}

function createPool(databaseUrl: string) {
  const max = parsePoolMax()
  const options =
    databaseUrl.includes("rds.amazonaws.com") || process.env.DATABASE_SSL === "require"
      ? ({ max, prepare: false, ssl: "require" } as const)
      : ({ max, prepare: false } as const)

  return postgres(databaseUrl, options)
}

function requireDatabaseUrlOrThrow(): string {
  const url = process.env.DATABASE_URL?.trim()
  if (!url) {
    throw new Error(
      "DATABASE_URL is missing. Set it in .env or load from AWS Secrets Manager before using the DB.",
    )
  }
  return url
}

/**
 * If `DATABASE_URL` changes after first use (e.g. secrets re-fetched, or tests swapping env),
 * drop the old `postgres` pool so queries cannot keep hitting the wrong database.
 */
function resetPoolIfUrlChanged(resolved: string) {
  if (globalThis.__onenexium_db_url === undefined || globalThis.__onenexium_db_url === resolved) {
    return
  }
  const old = globalThis.__onenexium_postgres
  globalThis.__onenexium_postgres = undefined
  globalThis.__onenexium_drizzle = undefined
  if (old) {
    void old.end({ timeout: 5 }).catch(() => {
      // ignore: pool may already be closed
    })
  }
}

/**
 * Lazy Drizzle client — avoids requiring DATABASE_URL at module load (e.g. `next build`).
 */
export function getDb(): Db {
  const resolved = requireDatabaseUrlOrThrow()
  resetPoolIfUrlChanged(resolved)
  globalThis.__onenexium_db_url = resolved

  if (!globalThis.__onenexium_postgres) {
    globalThis.__onenexium_postgres = createPool(resolved)
  }

  if (!globalThis.__onenexium_drizzle) {
    globalThis.__onenexium_drizzle = drizzle(globalThis.__onenexium_postgres, {
      schema,
    })
  }

  return globalThis.__onenexium_drizzle
}

export { schema }
