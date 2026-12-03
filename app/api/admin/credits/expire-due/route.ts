/**
 * POST /api/admin/credits/expire-due — trigger the expiry sweep on demand.
 *
 * Cron also runs this on a schedule (Step 9), but admins occasionally need
 * to force a sweep:
 *   - After backfilling `expires_at` on legacy rows.
 *   - When a customer reports "my promo credits should have expired".
 *   - Smoke-testing a deployment.
 *
 * Combines two sweeps:
 *   1. `expireDueCredits()`        — token-level expiry (active credit
 *                                     rows past their `expires_at`).
 *   2. `expireStuckSessions()`     — session-level cleanup (active credit
 *                                     sessions past their `expires_at`).
 *
 * No request body. Returns counts so admin UI can show "expired N credits
 * across M rows".
 */
import { NextResponse } from "next/server"

import { getAdminSessionForApi } from "@/server/auth/require-admin"
import { expireDueCredits } from "@/server/billing/credits"
import { expireStuckSessions } from "@/server/billing/reservations"
import { errorToHttp } from "@/server/billing/http"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function POST() {
  const session = await getAdminSessionForApi()
  if (!session.ok) return session.response

  try {
    const now = new Date()
    const [tokens, sessions] = await Promise.all([
      expireDueCredits(now),
      expireStuckSessions(now),
    ])
    return NextResponse.json(
      {
        tokens: {
          expiredCount: tokens.expiredCount,
          totalCreditsExpired: tokens.totalCreditsExpired,
        },
        sessions: {
          expiredCount: sessions.expiredCount,
          releasedCredits: sessions.releasedCredits,
        },
        runAt: now.toISOString(),
        triggeredBy: session.user.id,
      },
      { status: 200 },
    )
  } catch (err) {
    const { status, body: errBody } = errorToHttp(err)
    if (status >= 500) {
      console.error("[admin/credits/expire-due] failed:", err)
    }
    return NextResponse.json(errBody, { status })
  }
}
