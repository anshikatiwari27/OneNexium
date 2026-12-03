/**
 * GET /api/credits/history — paginated `credit_tokens` ledger view.
 *
 * Query params (all optional):
 *   limit   — 1..200, default 50
 *   cursor  — ISO timestamp; returns rows with `created_at < cursor` (DESC paging)
 *   type    — filter by `transaction_type` (purchase | usage | refund | …)
 *
 * Response: 200 OK
 *   {
 *     items: [
 *       {
 *         id, transactionType, source, amount, balanceAfter, status,
 *         description, referenceId, createdAt, expiresAt, metadata
 *       },
 *       ...
 *     ],
 *     nextCursor: string | null,   // pass back as `cursor` for the next page
 *   }
 *
 * Server-side filter: `eq(creditTokens.userId, userId)` is non-negotiable —
 * users only ever see their own ledger.
 */
import type { NextRequest } from "next/server"

import { requireUserId } from "@/server/workspace/session"
import { isWorkspaceError } from "@/server/workspace/errors"
import { bootstrapRuntimeSecrets } from "@/server/secrets/bootstrap-runtime-env"

import { getHistory } from "@/server/billing/credits"
import { errorToHttp } from "@/server/billing/http"
import {
  CREDIT_TRANSACTION_TYPES,
  type CreditTransactionType,
} from "@/server/db/schema"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const MAX_LIMIT = 200

function parseLimit(raw: string | null): number {
  const fallback = 50
  if (!raw) return fallback
  const n = Number.parseInt(raw, 10)
  if (!Number.isFinite(n) || n <= 0) return fallback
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

export async function GET(req: NextRequest) {
  try {
    await bootstrapRuntimeSecrets()
  } catch (err) {
    console.error("[credits/history] secrets bootstrap failed:", err)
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

  const params = req.nextUrl.searchParams
  const limit = parseLimit(params.get("limit"))
  const cursor = params.get("cursor")?.trim() || undefined
  const type = parseType(params.get("type"))

  try {
    const page = await getHistory({
      userId,
      limit,
      ...(cursor ? { cursor } : {}),
      ...(type ? { type } : {}),
    })

    /*
     * Trim the metadata before sending. Some `metadata` values (e.g. the
     * `pricing` snapshot from settled sessions) are useful for support
     * but can leak buffer/markup details we'd rather not surface to the
     * end user. Keep the user-meaningful subset.
     */
    const safeItems = page.items.map((row) => ({
      id: row.id,
      transactionType: row.transactionType,
      source: row.source,
      amount: row.amount,
      balanceAfter: row.balanceAfter,
      status: row.status,
      description: row.description,
      referenceId: row.referenceId,
      createdAt: row.createdAt.toISOString(),
      expiresAt: row.expiresAt ? row.expiresAt.toISOString() : null,
      metadata: pickPublicMetadata(row.metadata ?? null),
    }))

    return Response.json(
      { items: safeItems, nextCursor: page.nextCursor },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    )
  } catch (err) {
    const { status, body } = errorToHttp(err)
    if (status >= 500) {
      console.error("[credits/history] failed:", err)
    }
    return Response.json(body, { status })
  }
}

interface PublicMetadata {
  packId?: string
  featureKey?: string
  model?: string
  modelId?: string
  sessionId?: string
  runId?: string
  currency?: string
  chargedUsdCents?: number
}

/**
 * Whitelist what we expose from `credit_tokens.metadata` to the client.
 * Anything not in this list (e.g. internal pricing snapshot, Stripe event
 * id, admin notes) is dropped before the response is sent.
 */
function pickPublicMetadata(
  raw: Record<string, unknown> | null,
): PublicMetadata | null {
  if (!raw) return null
  const safe: PublicMetadata = {}
  if (typeof raw.packId === "string") safe.packId = raw.packId
  if (typeof raw.featureKey === "string") safe.featureKey = raw.featureKey
  if (typeof raw.model === "string") safe.model = raw.model
  if (typeof raw.modelId === "string") safe.modelId = raw.modelId
  if (typeof raw.sessionId === "string") safe.sessionId = raw.sessionId
  if (typeof raw.runId === "string") safe.runId = raw.runId
  if (typeof raw.currency === "string") safe.currency = raw.currency
  if (typeof raw.chargedUsdCents === "number") {
    safe.chargedUsdCents = raw.chargedUsdCents
  }
  return Object.keys(safe).length > 0 ? safe : null
}
