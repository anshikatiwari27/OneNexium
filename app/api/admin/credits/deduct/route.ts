/**
 * POST /api/admin/credits/deduct — manual credit debit.
 *
 * Use cases:
 *   - Clawback after fraud / abuse confirmed.
 *   - Reverse a mistakenly-granted bonus.
 *   - Trim balance after a support correction.
 *
 * Body:
 *   {
 *     userId:           string,    // who to debit
 *     amount:           number,    // positive integer (sign applied internally)
 *     transactionType?: "adjustment" | "usage",
 *     ticketId:         string,    // idempotency key suffix
 *     description?:     string,
 *   }
 *
 * Idempotency key: `admin:deduct:{ticketId}`.
 *
 * Response: 200 OK with `{ inserted, token, balanceAfter }`.
 * Errors: 402 INSUFFICIENT_FUNDS when the wallet can't cover the debit.
 */
import { NextResponse, type NextRequest } from "next/server"
import { z } from "zod"

import { getAdminSessionForApi } from "@/server/auth/require-admin"
import { deductCredits } from "@/server/billing/credits"
import { errorToHttp } from "@/server/billing/http"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const bodySchema = z.object({
  userId: z.string().uuid(),
  amount: z.number().int().positive().max(10_000_000),
  transactionType: z.enum(["adjustment", "usage"]).default("adjustment"),
  ticketId: z.string().min(3).max(120),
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
    const result = await deductCredits({
      userId: body.userId,
      amount: body.amount,
      transactionType: body.transactionType,
      source: "admin",
      idempotencyKey: `admin:deduct:${body.ticketId}`,
      description: body.description ?? "Admin deduction",
      metadata: { adminUserId: session.user.id, ticketId: body.ticketId },
    })

    return NextResponse.json(result, { status: 200 })
  } catch (err) {
    const { status, body: errBody } = errorToHttp(err)
    if (status >= 500) {
      console.error("[admin/credits/deduct] failed:", err)
    }
    return NextResponse.json(errBody, { status })
  }
}
