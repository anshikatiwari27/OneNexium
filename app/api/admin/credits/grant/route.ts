/**
 * POST /api/admin/credits/grant — manual credit grant.
 *
 * Use cases:
 *   - Signup bonus / promo campaign top-up.
 *   - Goodwill comp after an outage.
 *   - Dispute resolution where the support ticket says "give them N credits".
 *
 * Body:
 *   {
 *     userId:           string,    // who to credit
 *     amount:           number,    // positive integer
 *     source?:          "promotional" | "referral" | "subscription" | "admin" | "system" | "paid",
 *     transactionType?: "bonus" | "promotional" | "referral" | "subscription_grant" | "adjustment" | "purchase",
 *     ticketId:         string,    // support ticket / Linear / Zendesk id; used as the
 *                                  //   stable idempotency key suffix so a flaky retry
 *                                  //   never double-grants. REQUIRED — no fallback.
 *     description?:     string,
 *     expiresAt?:       string,    // ISO 8601 — optional grant expiry
 *   }
 *
 * Idempotency key sent to the ledger:
 *   `admin:grant:{ticketId}` — one ticket = one grant, period.
 *
 * Response: 200 OK
 *   {
 *     inserted:     boolean,       // false on idempotent retry
 *     token:        CreditTokenRow,// the persisted ledger row
 *     balanceAfter: number,
 *   }
 *
 * Errors: 401/403 from the admin guard · 400 invalid body · 402 (won't apply
 * to grants — these only add credits) · 500 internal.
 */
import { NextResponse, type NextRequest } from "next/server"
import { z } from "zod"

import { getAdminSessionForApi } from "@/server/auth/require-admin"
import { addCredits } from "@/server/billing/credits"
import { errorToHttp } from "@/server/billing/http"
import {
  CREDIT_SOURCES,
  CREDIT_TRANSACTION_TYPES,
} from "@/server/db/schema"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const GRANTABLE_SOURCES = CREDIT_SOURCES.filter((s) => s !== "system") as Exclude<
  (typeof CREDIT_SOURCES)[number],
  "system"
>[]
const GRANTABLE_TYPES = CREDIT_TRANSACTION_TYPES.filter(
  (t) => t !== "usage" && t !== "expiry" && t !== "refund",
) as Exclude<
  (typeof CREDIT_TRANSACTION_TYPES)[number],
  "usage" | "expiry" | "refund"
>[]

const bodySchema = z.object({
  userId: z.string().uuid(),
  amount: z.number().int().positive().max(10_000_000),
  source: z.enum(GRANTABLE_SOURCES as [string, ...string[]]).default("admin"),
  transactionType: z
    .enum(GRANTABLE_TYPES as [string, ...string[]])
    .default("bonus"),
  ticketId: z.string().min(3).max(120),
  description: z.string().max(500).optional(),
  expiresAt: z
    .string()
    .datetime({ offset: true })
    .optional()
    .transform((v) => (v ? new Date(v) : undefined)),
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
    const result = await addCredits({
      userId: body.userId,
      amount: body.amount,
      source: body.source as (typeof CREDIT_SOURCES)[number],
      transactionType:
        body.transactionType as (typeof CREDIT_TRANSACTION_TYPES)[number],
      idempotencyKey: `admin:grant:${body.ticketId}`,
      description: body.description ?? `Admin grant (${body.transactionType})`,
      ...(body.expiresAt ? { expiresAt: body.expiresAt } : {}),
      metadata: { adminUserId: session.user.id, ticketId: body.ticketId },
    })

    return NextResponse.json(result, { status: 200 })
  } catch (err) {
    const { status, body: errBody } = errorToHttp(err)
    if (status >= 500) {
      console.error("[admin/credits/grant] failed:", err)
    }
    return NextResponse.json(errBody, { status })
  }
}
