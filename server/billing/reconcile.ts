/**
 * Credit Management Engine — wallet reconciliation scanner.
 *
 * Cron-callable safety net that verifies the cached invariant the ledger
 * writer enforces:
 *
 *   users.credit_balance == SUM(credit_tokens.amount) for that user
 *
 * Drift between the cache and the ledger sum means a code bug or a manual
 * SQL touch — extremely rare, but if it happens we must catch it before
 * it compounds. The scanner returns a structured report so the cron can:
 *   - alert via metrics (drift count > 0 → page on-call), and/or
 *   - auto-correct (call `recomputeCachedBalance` for each drifted user).
 *
 * Reservation note:
 *   `users.reserved_credits` is a separate concept — it tracks in-flight
 *   session holds, NOT cumulative ledger movement. The invariant above
 *   intentionally does NOT include it; reservations are validated by the
 *   `credit_sessions(active)` rows and the stuck-session sweep.
 *
 * Performance:
 *   The scan is a single grouped SQL aggregate, so it's O(rows) on the
 *   ledger table — fine up to millions of rows. We cap the result list to
 *   `limit` (default 500) drifted users; the cron is supposed to be a
 *   safety check, not a one-shot mass repair.
 */
import { sql } from "drizzle-orm"

import { getDb } from "@/server/db/client"
import { creditTokens, users } from "@/server/db/schema"
import { recomputeCachedBalance } from "@/server/billing/credits"

export interface WalletDrift {
  userId: string
  cachedBalance: number
  ledgerSum: number
  drift: number
}

export interface ReconcileReport {
  /** Number of users scanned (= rows in `users` table at scan time). */
  usersScanned: number
  /** Wallet drifts detected; capped at `limit`. */
  drifts: WalletDrift[]
  /** When set: number of `recomputeCachedBalance()` calls that succeeded. */
  autoRepaired?: number
  /** Wall-clock time of the scan (ISO). */
  scannedAt: string
}

export interface ReconcileOptions {
  /** Max number of drifted users to return / repair. Default 500. */
  limit?: number
  /** When true, call `recomputeCachedBalance()` for each drifted user. */
  autoRepair?: boolean
}

/**
 * Run the reconciliation scan. Pure read by default; pass `autoRepair: true`
 * to additionally rewrite the cached balance on drifted rows.
 */
export async function reconcileWallets(
  opts: ReconcileOptions = {},
): Promise<ReconcileReport> {
  const limit = Math.min(Math.max(opts.limit ?? 500, 1), 5_000)
  const db = getDb()

  /*
   * Single grouped scan via the query builder — keeps types honest and
   * avoids driver-specific result shapes.
   *   - LEFT JOIN so users with NO ledger rows still appear (drifts if
   *     their cache is non-zero).
   *   - `COALESCE(SUM, 0)::int` so `ledger_sum` is always a plain integer.
   *   - `HAVING` filters to drifted rows only, keeping the result tiny.
   */
  const driftRows = await db
    .select({
      userId: users.id,
      cachedBalance: users.creditBalance,
      ledgerSum: sql<number>`COALESCE(SUM(${creditTokens.amount}), 0)::int`,
    })
    .from(users)
    .leftJoin(creditTokens, sql`${creditTokens.userId} = ${users.id}`)
    .groupBy(users.id, users.creditBalance)
    .having(
      sql`${users.creditBalance} <> COALESCE(SUM(${creditTokens.amount}), 0)::int`,
    )
    .limit(limit)

  const drifts: WalletDrift[] = driftRows.map((r) => ({
    userId: r.userId,
    cachedBalance: Number(r.cachedBalance ?? 0),
    ledgerSum: Number(r.ledgerSum ?? 0),
    drift: Number(r.cachedBalance ?? 0) - Number(r.ledgerSum ?? 0),
  }))

  let autoRepaired: number | undefined
  if (opts.autoRepair && drifts.length > 0) {
    autoRepaired = 0
    for (const d of drifts) {
      try {
        await recomputeCachedBalance(d.userId)
        autoRepaired += 1
      } catch (err) {
        console.error("[credits] reconcile auto-repair failed", d.userId, err)
      }
    }
  }

  // Total user count is a small, indexed COUNT — kept separate so the main
  // query stays O(drift). Useful in the report for the
  // "we scanned 12,000 users and found 0 drifts" reassurance line.
  const [scanned] = await db
    .select({ count: sql<number>`COUNT(*)::int` })
    .from(users)

  return {
    usersScanned: Number(scanned?.count ?? 0),
    drifts,
    ...(autoRepaired !== undefined ? { autoRepaired } : {}),
    scannedAt: new Date().toISOString(),
  }
}

/**
 * Cheap health probe — counts drifts without returning the list. Wraps the
 * same grouped/HAVING scan as `reconcileWallets()` but only fetches user IDs,
 * so the row count IS the drift count.
 *
 * Capped at `cap` (default 5000) — the health card just needs "is it >0?" /
 * "is it large?". A pathological deployment with hundreds of thousands of
 * drifts would have far bigger problems than this query truncating early.
 */
export async function countWalletDrifts(cap = 5_000): Promise<number> {
  const db = getDb()
  const rows = await db
    .select({ userId: users.id })
    .from(users)
    .leftJoin(creditTokens, sql`${creditTokens.userId} = ${users.id}`)
    .groupBy(users.id, users.creditBalance)
    .having(
      sql`${users.creditBalance} <> COALESCE(SUM(${creditTokens.amount}), 0)::int`,
    )
    .limit(cap)
  return rows.length
}

// Re-export so callers don't have to know the layering.
export { recomputeCachedBalance }
