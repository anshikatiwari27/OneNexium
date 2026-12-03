/**
 * POST /api/admin/credits/sessions/[id]/release — force-release a stuck session.
 *
 * The cron (Step 9) automatically releases sessions whose `expires_at` has
 * passed, but ops occasionally needs to act sooner — e.g. a user reports
 * "my balance shows credits held that I can't use". This endpoint:
 *
 *   - Releases the hold from `users.reserved_credits`.
 *   - Marks the session `aborted` with the supplied reason (default
 *     `client_disconnect`).
 *   - Writes no `usage` ledger row — caller pays for nothing.
 *
 * Body (optional):
 *   {
 *     reason?: "credit_exhausted" | "client_disconnect" | "provider_error" | "expired"
 *   }
 *
 * Idempotent — the underlying `releaseSession` returns the existing terminal
 * state if the session is already settled/aborted/expired.
 */
import { NextResponse, type NextRequest } from "next/server"
import { z } from "zod"

import { getAdminSessionForApi } from "@/server/auth/require-admin"
import { releaseSession } from "@/server/billing/reservations"
import { errorToHttp } from "@/server/billing/http"
import { CREDIT_ABORT_REASONS } from "@/server/db/schema"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const bodySchema = z.object({
  reason: z
    .enum(CREDIT_ABORT_REASONS as unknown as [string, ...string[]])
    .default("client_disconnect"),
})

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const session = await getAdminSessionForApi()
  if (!session.ok) return session.response

  const { id: sessionId } = await context.params
  if (!sessionId) {
    return NextResponse.json(
      { error: { code: "INVALID", message: "sessionId is required" } },
      { status: 400 },
    )
  }

  let raw: unknown = {}
  try {
    raw = await request.json()
  } catch {
    // Body is optional — fall through with default reason.
  }
  const parsed = bodySchema.safeParse(raw ?? {})
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: "INVALID",
          message: parsed.error.issues[0]?.message ?? "Invalid input",
        },
      },
      { status: 400 },
    )
  }

  try {
    const result = await releaseSession({
      sessionId,
      reason: parsed.data.reason as (typeof CREDIT_ABORT_REASONS)[number],
    })
    return NextResponse.json(
      {
        sessionId: result.session.id,
        status: result.session.status,
        reservedCredits: result.reservedCredits,
        chargedCredits: result.chargedCredits,
        closed: result.closed,
        triggeredBy: session.user.id,
      },
      { status: 200 },
    )
  } catch (err) {
    const { status, body: errBody } = errorToHttp(err)
    if (status >= 500) {
      console.error("[admin/credits/sessions/release] failed:", err)
    }
    return NextResponse.json(errBody, { status })
  }
}
