/**
 * POST /api/admin/credits/refund — refund a previously-granted credit row.
 *
 * Use case: Stripe charge was reversed (chargeback, manual refund). The
 * `charge.refunded` webhook handler in `app/api/webhooks/stripe/route.ts`
 * already writes a proportional `adjustment` debit, but admin tooling lets
 * support correct the row to a proper `refund` and flip the original
 * purchase row's status to `refunded` once the original token id is known.
 *
 * Body:
 *   {
 *     originalTokenId: string,  // credit_tokens row to refund
 *     amount:          number,  // positive integer; <= original.amount
 *     ticketId:        string,  // idempotency key suffix
 *     description?:    string,
 *   }
 *
 * Idempotency key: `refund:{originalTokenId}` (full) or
 *                  `refund:{originalTokenId}:{amount}` (partial),
 * matching the conventions in `refundCredits()`.
 *
 * Response: 200 OK with `{ inserted, token, balanceAfter }`.
 */
import { NextResponse, type NextRequest } from "next/server"
import { z } from "zod"

import { getAdminSessionForApi } from "@/server/auth/require-admin"
import { refundCredits } from "@/server/billing/credits"
import { errorToHttp } from "@/server/billing/http"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const bodySchema = z.object({
  originalTokenId: z.string().uuid(),
  amount: z.number().int().positive().max(10_000_000),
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
    const result = await refundCredits({
      originalTokenId: body.originalTokenId,
      amount: body.amount,
      description: body.description ?? "Admin-issued refund",
      metadata: { adminUserId: session.user.id, ticketId: body.ticketId },
    })

    return NextResponse.json(result, { status: 200 })
  } catch (err) {
    const { status, body: errBody } = errorToHttp(err)
    if (status >= 500) {
      console.error("[admin/credits/refund] failed:", err)
    }
    return NextResponse.json(errBody, { status })
  }
}
