/**
 * GET /api/credits/sessions/active — in-flight reservation summary.
 *
 * Returns the user's currently-active credit sessions (an "AI session" =
 * one streaming chat / build / agent turn that has reserved credits but
 * hasn't yet been settled). Drives the navbar's "consuming credits…"
 * indicator and the "running out of credits — abort?" banner.
 *
 * Response: 200 OK
 *   {
 *     items: [
 *       {
 *         id, featureKey, modelId, reservedCredits, usedCredits,
 *         inputTokens, outputTokens, startedAt, expiresAt,
 *         traceId, aiRunId
 *       }, ...
 *     ],
 *     totalReserved: number,   // sum of reservedCredits across active sessions
 *     totalUsed: number,       // running mid-stream debit projection
 *   }
 *
 * Capped at 20 rows by the service layer — anything over that is a stuck-
 * session situation and the safety sweep is responsible for cleanup.
 */
import { requireUserId } from "@/server/workspace/session"
import { isWorkspaceError } from "@/server/workspace/errors"
import { bootstrapRuntimeSecrets } from "@/server/secrets/bootstrap-runtime-env"

import { errorToHttp } from "@/server/billing/http"
import { listActiveSessions } from "@/server/billing/reservations"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function GET() {
  try {
    await bootstrapRuntimeSecrets()
  } catch (err) {
    console.error("[credits/sessions/active] secrets bootstrap failed:", err)
  }

  let userId: string
  try {
    userId = await requireUserId()
  } catch (err) {
    if (isWorkspaceError(err) && err.code === "UNAUTHORIZED") {
      return Response.json(
        { error: { code: "UNAUTHORIZED", message: "Sign in required" } },
        { status: 401 },
      )
    }
    return Response.json(
      { error: { code: "UNAUTHORIZED", message: "Unauthorized" } },
      { status: 401 },
    )
  }

  try {
    const sessions = await listActiveSessions(userId)
    const items = sessions.map((s) => ({
      id: s.id,
      featureKey: s.featureKey,
      modelId: s.modelId,
      reservedCredits: s.reservedCredits,
      usedCredits: s.usedCredits,
      inputTokens: s.inputTokens,
      outputTokens: s.outputTokens,
      startedAt: s.startedAt.toISOString(),
      expiresAt: s.expiresAt.toISOString(),
      traceId: s.traceId,
      aiRunId: s.aiRunId,
    }))
    const totalReserved = items.reduce((sum, s) => sum + s.reservedCredits, 0)
    const totalUsed = items.reduce((sum, s) => sum + s.usedCredits, 0)
    return Response.json(
      { items, totalReserved, totalUsed },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    )
  } catch (err) {
    const { status, body } = errorToHttp(err)
    if (status >= 500) {
      console.error("[credits/sessions/active] failed:", err)
    }
    return Response.json(body, { status })
  }
}
