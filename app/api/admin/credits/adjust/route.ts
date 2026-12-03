/**
 * POST /api/admin/credits/adjust — signed manual adjustment.
 *
 * Catch-all admin tool for cases that don't fit the other endpoints. Always
 * recorded as `transaction_type=adjustment, source=admin` so finance can
 * tell ad-hoc adjustments from purchase / usage flow at a glance.
 *
 * Body:
 *   {
 *     userId:       string,
 *     delta:        number,   // signed integer; +N grants, -N deducts
 *     ticketId:     string,
 *     reason:       string,   // free-text — required for audit
 *     description?: string,
 *   }
 *
 * Idempotency key: `admin:adjust:{ticketId}`.
 */
import { NextResponse, type NextRequest } from "next/server"
import { z } from "zod"

import { getAdminSessionForApi } from "@/server/auth/require-admin"
import { adjustCredits } from "@/server/billing/credits"
import { errorToHttp } from "@/server/billing/http"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const bodySchema = z.object({
  userId: z.string().uuid(),
  delta: z
    .number()
    .int()
    .refine((n) => n !== 0, "delta must be non-zero")
    .refine((n) => Math.abs(n) <= 10_000_000, "delta out of range"),
  ticketId: z.string().min(3).max(120),
  reason: z.string().min(3).max(500),
  description: z.string().max(500).optional(),
})

export async function POST(request: NextRequest) {
  const session = await getAdminSessionForApi()
  if (!session.ok) return session.response

  let raw: unknown
  try {
    raw = await request.json()
  } catch {
    return NextResponse.json(
      { error: { code: "INVALID_BODY", message: "Invalid JSON body" } },
      { status: 400 },
    )
  }

  const parsed = bodySchema.safeParse(raw)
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
  const body = parsed.data

  try {
    const result = await adjustCredits({
      userId: body.userId,
      delta: body.delta,
      idempotencyKey: `admin:adjust:${body.ticketId}`,
      description: body.description ?? `Admin adjustment: ${body.reason}`,
      metadata: {
        adminUserId: session.user.id,
        ticketId: body.ticketId,
        reasonText: body.reason,
      },
    })

    return NextResponse.json(result, { status: 200 })
  } catch (err) {
    const { status, body: errBody } = errorToHttp(err)
    if (status >= 500) {
      console.error("[admin/credits/adjust] failed:", err)
    }
    return NextResponse.json(errBody, { status })
  }
}
