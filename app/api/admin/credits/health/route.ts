/**
 * GET /api/admin/credits/health — credit engine ops dashboard read.
 *
 * Powers the admin "Credits" health card. Cheap aggregate queries — safe
 * to call on every page load.
 *
 * Response:
 *   {
 *     active:     {
 *       activeSessionCount:    number,
 *       stuckSessionCount:     number,  // active + expires_at < now()
 *       oldestActiveStartedAt: string | null,
 *     },
 *     wallet: {
 *       totalUsers:       number,
 *       totalBalance:     number,    // sum of cached balances
 *       totalReserved:    number,    // sum of reservedCredits across all users
 *       walletDriftCount: number,    // see reconcile.ts
 *     },
 *     ledger: {
 *       last24h: {
 *         purchases:  { rows: number, credits: number },
 *         usage:      { rows: number, credits: number },
 *         refunds:    { rows: number, credits: number },
 *         expiry:     { rows: number, credits: number },
 *         adjustments:{ rows: number, credits: number },
 *       },
 *     },
 *   }
 */
import { NextResponse } from "next/server"
import { and, eq, gte, lt, sql } from "drizzle-orm"

import { getAdminSessionForApi } from "@/server/auth/require-admin"
import { getDb } from "@/server/db/client"
import { creditSessions, creditTokens, users } from "@/server/db/schema"
import { countWalletDrifts } from "@/server/billing/reconcile"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const TX_TYPES = ["purchase", "usage", "refund", "expiry", "adjustment"] as const

type Last24hBucket = (typeof TX_TYPES)[number]
type Last24hRow = { transaction_type: Last24hBucket; rows: number; credits: number }

export async function GET() {
  const session = await getAdminSessionForApi()
  if (!session.ok) return session.response

  const db = getDb()
  const now = new Date()
  const past24h = new Date(now.getTime() - 24 * 60 * 60 * 1000)

  /*
   * All counters in parallel — every query is index-backed, so the wall-
   * clock cost is roughly the slowest one.
   */
  const [activeSessions, stuckCount, oldestActive, walletAgg, drifts, last24hAgg] =
    await Promise.all([
      // Active session count
      db
        .select({ count: sql<number>`COUNT(*)::int` })
        .from(creditSessions)
        .where(eq(creditSessions.status, "active"))
        .then((r) => r[0]?.count ?? 0),

      // Stuck = active + expires_at < now (the cron's input)
      db
        .select({ count: sql<number>`COUNT(*)::int` })
        .from(creditSessions)
        .where(
          and(
            eq(creditSessions.status, "active"),
            lt(creditSessions.expiresAt, now),
          ),
        )
        .then((r) => r[0]?.count ?? 0),

      // Oldest started_at among active sessions — lets ops spot a gradual leak.
      db
        .select({ startedAt: creditSessions.startedAt })
        .from(creditSessions)
        .where(eq(creditSessions.status, "active"))
        .orderBy(creditSessions.startedAt)
        .limit(1)
        .then((r) => r[0]?.startedAt ?? null),

      // Wallet aggregate
      db
        .select({
          totalUsers: sql<number>`COUNT(*)::int`,
          totalBalance: sql<number>`COALESCE(SUM(${users.creditBalance}), 0)::int`,
          totalReserved: sql<number>`COALESCE(SUM(${users.reservedCredits}), 0)::int`,
        })
        .from(users)
        .then(
          (r) =>
            r[0] ?? { totalUsers: 0, totalBalance: 0, totalReserved: 0 },
        ),

      countWalletDrifts(),

      // 24-hour transaction summary, grouped by type. We only emit the
      // five buckets the dashboard cares about; others (`bonus`,
      // `promotional`, etc.) get folded into `adjustments` client-side
      // if needed.
      db
        .select({
          transaction_type: creditTokens.transactionType,
          rows: sql<number>`COUNT(*)::int`,
          credits: sql<number>`COALESCE(SUM(${creditTokens.amount}), 0)::int`,
        })
        .from(creditTokens)
        .where(gte(creditTokens.createdAt, past24h))
        .groupBy(creditTokens.transactionType),
    ])

  const last24hMap = new Map<Last24hBucket, Last24hRow>()
  for (const row of last24hAgg as unknown as Last24hRow[]) {
    if ((TX_TYPES as readonly string[]).includes(row.transaction_type)) {
      last24hMap.set(row.transaction_type, row)
    }
  }
  const emptyBucket = { rows: 0, credits: 0 }
  const bucket = (k: Last24hBucket) => {
    const r = last24hMap.get(k)
    return r ? { rows: r.rows, credits: Math.abs(r.credits) } : emptyBucket
  }

  return NextResponse.json(
    {
      active: {
        activeSessionCount: activeSessions,
        stuckSessionCount: stuckCount,
        oldestActiveStartedAt:
          oldestActive instanceof Date ? oldestActive.toISOString() : null,
      },
      wallet: {
        totalUsers: walletAgg.totalUsers,
        totalBalance: walletAgg.totalBalance,
        totalReserved: walletAgg.totalReserved,
        walletDriftCount: drifts,
      },
      ledger: {
        last24h: {
          purchases: bucket("purchase"),
          usage: bucket("usage"),
          refunds: bucket("refund"),
          expiry: bucket("expiry"),
          adjustments: bucket("adjustment"),
        },
      },
      generatedAt: now.toISOString(),
    },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  )
}
