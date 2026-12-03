/**
 * POST /api/internal/credits/reconcile — wallet drift scan.
 *
 * Cron-callable safety check. Verifies the invariant
 *   `users.credit_balance == SUM(credit_tokens.amount)` for each user.
 *
 * Body (optional):
 *   {
 *     limit?:      number,   // 1..5000, default 500
 *     autoRepair?: boolean,  // when true, fix drifts via recomputeCachedBalance
 *   }
 *
 * Response:
 *   {
 *     usersScanned: number,
 *     drifts:       [{ userId, cachedBalance, ledgerSum, drift }, ...],
 *     autoRepaired: number,   // present only when autoRepair was true
 *     scannedAt:    string,
 *   }
 *
 * Auth: same shared-secret guard as `/api/internal/credits/expire`.
 *
 * Recommended cadence: once a day. `autoRepair` is OFF by default — start
 * read-only so you can see what drifts before letting cron auto-correct.
 */
import { NextResponse, type NextRequest } from "next/server"
import { z } from "zod"

import { bootstrapRuntimeSecrets } from "@/server/secrets/bootstrap-runtime-env"
import { reconcileWallets } from "@/server/billing/reconcile"
import { errorToHttp } from "@/server/billing/http"
import { verifyInternalRequest } from "@/server/billing/internal-auth"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
export const maxDuration = 600

const bodySchema = z
  .object({
    limit: z.number().int().positive().max(5_000).optional(),
    autoRepair: z.boolean().optional(),
  })
  .default({})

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
    console.error("[internal/credits/reconcile] secrets bootstrap failed:", err)
  }

  const auth = verifyInternalRequest(request.headers)
  if (!auth.ok) {
    if (auth.reason !== "wrong_secret") {
      console.warn("[internal/credits/reconcile] auth rejected:", auth.reason)
    }
    return authError(auth.reason, auth.status)
  }

  let raw: unknown = {}
  try {
    raw = await request.json()
  } catch {
    // Empty body is fine — defaults apply.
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
    const report = await reconcileWallets({
      ...(parsed.data.limit !== undefined ? { limit: parsed.data.limit } : {}),
      ...(parsed.data.autoRepair !== undefined
        ? { autoRepair: parsed.data.autoRepair }
        : {}),
    })

    if (report.drifts.length > 0) {
      console.error(
        "[internal/credits/reconcile] drift detected",
        report.drifts.length,
        "users (autoRepaired=" + (report.autoRepaired ?? 0) + ")",
      )
    }

    return NextResponse.json(report, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    })
  } catch (err) {
    const { status, body } = errorToHttp(err)
    if (status >= 500) {
      console.error("[internal/credits/reconcile] failed:", err)
    }
    return NextResponse.json(body, { status })
  }
}
