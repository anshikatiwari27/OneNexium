import { readFileSync } from "fs"
import { join } from "path"

import { sql } from "drizzle-orm"

import { getDb } from "@/server/db/client"

export type AdminSystemSnapshot = {
  nodeEnv: string
  publicSiteUrl: string | null
  publicAppsDomain: string | null
  serverAppsDomain: string | null
  appVersion: string
  awsRegion: string | null
  databaseReachable: boolean
}

/**
 * Read-only operational context for super-admins (no secrets).
 */
export async function getAdminSystemSnapshot(): Promise<AdminSystemSnapshot> {
  let appVersion = "unknown"
  try {
    const raw = readFileSync(join(process.cwd(), "package.json"), "utf-8")
    const pkg = JSON.parse(raw) as { version?: string }
    if (typeof pkg.version === "string" && pkg.version.length > 0) {
      appVersion = pkg.version
    }
  } catch {
    // keep unknown
  }

  let databaseReachable = false
  try {
    const db = getDb()
    await db.execute(sql`select 1`)
    databaseReachable = true
  } catch {
    databaseReachable = false
  }

  return {
    nodeEnv: process.env.NODE_ENV ?? "development",
    publicSiteUrl: process.env.NEXT_PUBLIC_SITE_URL?.trim() || null,
    publicAppsDomain: process.env.NEXT_PUBLIC_APPS_DOMAIN?.trim() || null,
    serverAppsDomain: process.env.APPS_DOMAIN?.trim() || null,
    appVersion,
    awsRegion: process.env.AWS_REGION?.trim() || null,
    databaseReachable,
  }
}
