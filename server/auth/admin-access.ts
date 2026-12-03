import { cache } from "react"
import { eq } from "drizzle-orm"

import { getDb } from "@/server/db/client"
import { users } from "@/server/db/schema"

/**
 * Who may open /admin and call /api/admin/*:
 * 1) `users.is_platform_admin` when true (seeded or future ops tooling) — no duplicate email list in SM.
 * 2) `AUTH_ADMIN_EMAILS` comma-separated list (env / Secrets Manager).
 * 3) When that env is unset: non-production only — any signed-in user (local-dev workflow).
 *
 * Wrapped with React `cache()` so the DB hit is deduplicated within a single
 * server request (layout + page + server-action all resolve to one call).
 */
export const isAdminViewer = cache(async function isAdminViewer(
  email: string | null | undefined,
  userId: string | null | undefined,
): Promise<boolean> {
  if (userId) {
    const rows = await getDb()
      .select({ is: users.isPlatformAdmin })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1)
    if (rows[0]?.is === true) return true
  }

  const raw = process.env.AUTH_ADMIN_EMAILS?.trim()
  if (!raw) return process.env.NODE_ENV !== "production"

  const allowed = raw
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean)

  if (allowed.length === 0) return process.env.NODE_ENV !== "production"
  if (!email) return false
  return allowed.includes(email.toLowerCase())
})
