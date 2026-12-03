/**
 * POST /api/internal/credits/expire — cron-callable expiry sweep.
 *
 * Runs both:
 *   1. `expireDueCredits()`     — token-level: writes `expiry` debits for any
 *                                  active credit rows past their `expires_at`.
 *   2. `expireStuckSessions()`  — session-level: releases holds and marks
 *                                  active reservations past their `expires_at`
 *                                  as `expired`.
 *
 * Auth: header `Authorization: Bearer $CREDITS_CRON_SECRET` (or
 *       `x-credits-cron-secret`). Constant-time compared.
 *
 * Idempotent — safe to call as often as the scheduler likes; both sweeps
 * use ledger idempotency keys (`expiry:{tokenId}` / session-row state) so
 * a re-run within the same tick is a no-op.
 *
 * Recommended cadence:
 *   - Stuck sessions:  every 1 minute (TTL is 15 min by default).
 *   - Token expiry:    every 1 hour  (granularity = day usually fine).
 *   This single endpoint runs both; the rate limit you give it is the
 *   stuck-session rate.
 */
import { NextResponse, type NextRequest } from "next/server"

import { bootstrapRuntimeSecrets } from "@/server/secrets/bootstrap-runtime-env"
import { expireDueCredits } from "@/server/billing/credits"
import { expireStuckSessions } from "@/server/billing/reservations"
import { errorToHttp } from "@/server/billing/http"
import { verifyInternalRequest } from "@/server/billing/internal-auth"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
/** Long enough for a slow ledger sweep on a large catalog. */
export const maxDuration = 300

function authError(reason: string, status: number): Response {
  return NextResponse.json(
    {
      error: {
        code: reason.toUpperCase(),
        message:
          reason === "not_configured"
            ? "CREDITS_CRON_SECRET is not set on this deployment"
            : "Internal endpoint requires a valid cron secret",
      },
    },
    { status },
  )
}

export async function POST(request: NextRequest) {
  try {
    await bootstrapRuntimeSecrets()
  } catch (err) {
    console.error("[internal/credits/expire] secrets bootstrap failed:", err)
  }

  const auth = verifyInternalRequest(request.headers)
  if (!auth.ok) {
    if (auth.reason !== "wrong_secret") {
      console.warn("[internal/credits/expire] auth rejected:", auth.reason)
    }
    return authError(auth.reason, auth.status)
  }

  try {
    const now = new Date()
    /*
     * Run independently — neither call holds locks the other touches, so
     * we do them in parallel for shorter wall-clock time.
     */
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
      },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    )
  } catch (err) {
    const { status, body } = errorToHttp(err)
    if (status >= 500) {
      console.error("[internal/credits/expire] failed:", err)
    }
    return NextResponse.json(body, { status })
  }
}
