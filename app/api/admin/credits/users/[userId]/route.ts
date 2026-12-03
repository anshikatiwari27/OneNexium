/**
 * GET /api/admin/credits/users/[userId] — full credits snapshot for one user.
 *
 * Drives the admin "user credits" panel. One-shot read, returns:
 *
 *   {
 *     user:    { id, email, name },
 *     balance: { creditBalance, reservedCredits, available },
 *     activeSessions: [...],   // currently in-flight reservations
 *     history: { items: [...], nextCursor },  // most recent ledger rows
 *   }
 *
 * Query params:
 *   limit  — history page size (1..200, default 50)
 *   cursor — paginate (passed through to /api/credits/history-style cursor)
 *   type   — optional CreditTransactionType filter
 */
import { NextResponse, type NextRequest } from "next/server"
import { eq } from "drizzle-orm"

import { getAdminSessionForApi } from "@/server/auth/require-admin"
import { getDb } from "@/server/db/client"
import {
  CREDIT_TRANSACTION_TYPES,
  type CreditTransactionType,
  users,
} from "@/server/db/schema"
import { getBalance, getHistory } from "@/server/billing/credits"
import { listActiveSessions } from "@/server/billing/reservations"
import { errorToHttp } from "@/server/billing/http"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const MAX_LIMIT = 200

function parseLimit(raw: string | null): number {
  if (!raw) return 50
  const n = Number.parseInt(raw, 10)
  if (!Number.isFinite(n) || n <= 0) return 50
  return Math.min(n, MAX_LIMIT)
}

function parseType(raw: string | null): CreditTransactionType | undefined {
  if (!raw) return undefined
  const trimmed = raw.trim()
  if (!CREDIT_TRANSACTION_TYPES.includes(trimmed as CreditTransactionType)) {
    return undefined
  }
  return trimmed as CreditTransactionType
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ userId: string }> },
) {
  const session = await getAdminSessionForApi()
  if (!session.ok) return session.response

  const { userId } = await context.params
  if (!userId || typeof userId !== "string") {
    return NextResponse.json(
      { error: { code: "INVALID", message: "userId is required" } },
      { status: 400 },
    )
  }

  const params = request.nextUrl.searchParams
  const limit = parseLimit(params.get("limit"))
  const cursor = params.get("cursor")?.trim() || undefined
  const type = parseType(params.get("type"))

  try {
    const db = getDb()
    const [userRow] = await db
      .select({ id: users.id, email: users.email, name: users.name })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1)

    if (!userRow) {
      return NextResponse.json(
        { error: { code: "USER_NOT_FOUND", message: `Unknown userId ${userId}` } },
        { status: 404 },
      )
    }

    /*
     * Three reads in parallel — independent. `getBalance` is a single-row
     * lookup; `listActiveSessions` and `getHistory` use the indexes added
     * in migration 0018.
     */
    const [balance, activeSessions, history] = await Promise.all([
      getBalance(userId),
      listActiveSessions(userId),
      getHistory({
        userId,
        limit,
        ...(cursor ? { cursor } : {}),
        ...(type ? { type } : {}),
      }),
    ])

    return NextResponse.json(
      {
        user: { id: userRow.id, email: userRow.email, name: userRow.name },
        balance,
        activeSessions: activeSessions.map((s) => ({
          ...s,
          startedAt: s.startedAt.toISOString(),
          expiresAt: s.expiresAt.toISOString(),
        })),
        history: {
          items: history.items.map((row) => ({
            ...row,
            createdAt: row.createdAt.toISOString(),
            updatedAt: row.updatedAt.toISOString(),
            expiresAt: row.expiresAt ? row.expiresAt.toISOString() : null,
          })),
          nextCursor: history.nextCursor,
        },
      },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    )
  } catch (err) {
    const { status, body: errBody } = errorToHttp(err)
    if (status >= 500) {
      console.error("[admin/credits/users/[userId]] failed:", err)
    }
    return NextResponse.json(errBody, { status })
  }
}
