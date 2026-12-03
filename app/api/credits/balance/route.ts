/**
 * GET /api/credits/balance — live wallet snapshot for the signed-in user.
 *
 * Response: 200 OK
 *   {
 *     creditBalance:    number,  // settled credits in the wallet
 *     reservedCredits:  number,  // sum of in-flight session holds
 *     available:        number,  // creditBalance - reservedCredits
 *   }
 *
 * Errors: 401 Unauthorized · 404 User row missing · 500 Internal
 *
 * This is the navbar's polling endpoint — keep it cheap. The query is a
 * single PK lookup on `users` (no SUM, no joins) — `getBalance()` reads
 * `users.credit_balance` and `users.reserved_credits` which are kept
 * in-sync by the ledger writer in real time.
 */
import { requireUserId } from "@/server/workspace/session"
import { isWorkspaceError } from "@/server/workspace/errors"
import { bootstrapRuntimeSecrets } from "@/server/secrets/bootstrap-runtime-env"

import { getBalance } from "@/server/billing/credits"
import { errorToHttp } from "@/server/billing/http"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

export async function GET() {
  try {
    await bootstrapRuntimeSecrets()
  } catch (err) {
    console.error("[credits/balance] secrets bootstrap failed:", err)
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
    const summary = await getBalance(userId)
    return Response.json(summary, {
      status: 200,
      headers: {
        // No HTTP caching — balance can change at any moment via webhook /
        // session settle. Frontend can use stale-while-revalidate via SWR.
        "Cache-Control": "no-store",
      },
    })
  } catch (err) {
    const { status, body } = errorToHttp(err)
    if (status >= 500) {
      console.error("[credits/balance] failed:", err)
    }
    return Response.json(body, { status })
  }
}
