/**
 * Credit Management Engine — atomic ledger writer.
 *
 * Single responsibility: take a fully-validated credit movement and commit
 * it to `credit_tokens` + `users.credit_balance` in one SQL transaction.
 *
 * Non-negotiable invariants enforced here:
 *   1. Idempotent: `(user_id, idempotency_key)` is unique. Duplicate writers
 *      (Stripe webhook retries, AI run retries, settle finally re-runs)
 *      collapse to a single ledger row + a single balance delta.
 *   2. Never goes negative: `WHERE credit_balance + amount >= 0` guard on
 *      the UPDATE. Two concurrent debits draining the same balance: exactly
 *      one wins, the other returns `INSUFFICIENT_FUNDS`.
 *   3. Append-only: rows here are never UPDATE/DELETEd by app code (the only
 *      mutation is the controlled `status` transition done by `markStatus()`
 *      for `expired` / `refunded` / `reversed`). The amount column is sealed
 *      after insert.
 *   4. Self-consistent: `users.credit_balance == SUM(credit_tokens.amount)`
 *      at every commit boundary.
 *
 * Higher-level business rules (sign of amount, valid sources/types, refund
 * correlation) live in `server/billing/credits.ts`. App code should import
 * from `credits.ts`, not from here.
 */
import { and, eq, sql } from "drizzle-orm"

import { getDb } from "@/server/db/client"
import {
  type CreditSource,
  type CreditTokenRow,
  type CreditTokenStatus,
  type CreditTransactionType,
  creditTokens,
  users,
} from "@/server/db/schema"

export class LedgerError extends Error {
  readonly code:
    | "INSUFFICIENT_FUNDS"
    | "USER_NOT_FOUND"
    | "DUPLICATE"
    | "INVALID"
    | "DB"

  constructor(code: LedgerError["code"], message: string) {
    super(message)
    this.code = code
    this.name = "LedgerError"
  }
}

export function isLedgerError(e: unknown): e is LedgerError {
  return e instanceof LedgerError
}

export interface AppendLedgerInput {
  userId: string
  /**
   * Signed amount. Positive = credit IN, negative = credit OUT.
   * Validation lives upstream in `credits.ts`; this layer just persists it.
   */
  amount: number
  transactionType: CreditTransactionType
  source: CreditSource
  status?: CreditTokenStatus
  expiresAt?: Date | null
  /**
   * MUST be unique per logical event for this user. Conventional shapes:
   *   - `purchase:stripe_evt:{event.id}`
   *   - `usage:session:{sessionId}`
   *   - `refund:{originalTransactionId}`
   *   - `bonus:signup:{userId}`
   *   - `admin:{ticketId}`
   */
  idempotencyKey: string
  referenceId?: string | null
  description?: string | null
  metadata?: CreditTokenRow["metadata"] | null
}

export interface AppendLedgerResult {
  /** True when this call inserted a new row; false when it collapsed on idempotency. */
  inserted: boolean
  /** The persisted ledger row (existing one when `inserted === false`). */
  token: CreditTokenRow
  /** Cached balance immediately after this transaction. */
  balanceAfter: number
}

/**
 * Atomically:
 *   1. INSERT the credit_tokens row (ON CONFLICT DO NOTHING — per-user idempotent).
 *   2. UPDATE users.credit_balance with the non-negative guard.
 *   3. Stamp credit_tokens.balance_after with the new balance.
 *
 * Wrapped in `db.transaction()` for ACID semantics. The transaction does
 * **no** network I/O outside Postgres — pricing and HTTP are handled before
 * BEGIN.
 */
export async function appendLedger(
  input: AppendLedgerInput,
): Promise<AppendLedgerResult> {
  if (!Number.isInteger(input.amount) || input.amount === 0) {
    throw new LedgerError("INVALID", "amount must be a non-zero integer")
  }
  if (!input.idempotencyKey.trim()) {
    throw new LedgerError("INVALID", "idempotencyKey is required")
  }

  const db = getDb()
  return db.transaction(async (tx) => {
    /*
     * 1. Idempotent insert. `balance_after` placeholder = 0; stamped at the
     *    end of the transaction with the freshly-updated user balance.
     */
    const insertedRows = await tx
      .insert(creditTokens)
      .values({
        userId: input.userId,
        amount: input.amount,
        transactionType: input.transactionType,
        source: input.source,
        status: input.status ?? "active",
        expiresAt: input.expiresAt ?? null,
        idempotencyKey: input.idempotencyKey,
        referenceId: input.referenceId ?? null,
        description: input.description ?? null,
        metadata: input.metadata ?? null,
        balanceAfter: 0,
      })
      .onConflictDoNothing({
        target: [creditTokens.userId, creditTokens.idempotencyKey],
      })
      .returning()

    if (insertedRows.length === 0) {
      // Duplicate writer — fetch and return the existing row, no balance mutation.
      const [existing] = await tx
        .select()
        .from(creditTokens)
        .where(
          and(
            eq(creditTokens.userId, input.userId),
            eq(creditTokens.idempotencyKey, input.idempotencyKey),
          ),
        )
        .limit(1)
      if (!existing) {
        throw new LedgerError("DB", "Idempotency conflict but no matching row")
      }
      return {
        inserted: false,
        token: existing,
        balanceAfter: existing.balanceAfter,
      }
    }
    const insertedToken = insertedRows[0]!

    /*
     * 2. Balance update with non-negative guard. If the WHERE fails to match
     *    (would-be-negative), the UPDATE returns 0 rows and we throw to
     *    roll back the transaction — no orphaned ledger row, no broken
     *    invariant.
     */
    const updatedUsers = await tx
      .update(users)
      .set({
        creditBalance: sql`${users.creditBalance} + ${input.amount}`,
        creditBalanceUpdatedAt: new Date(),
      })
      .where(
        and(
          eq(users.id, input.userId),
          sql`${users.creditBalance} + ${input.amount} >= 0`,
        ),
      )
      .returning({ creditBalance: users.creditBalance })

    if (updatedUsers.length === 0) {
      const [maybeUser] = await tx
        .select({ id: users.id })
        .from(users)
        .where(eq(users.id, input.userId))
        .limit(1)
      if (!maybeUser) {
        throw new LedgerError("USER_NOT_FOUND", `Unknown userId ${input.userId}`)
      }
      throw new LedgerError(
        "INSUFFICIENT_FUNDS",
        `Insufficient credits for user ${input.userId} (delta ${input.amount})`,
      )
    }
    const newBalance = updatedUsers[0]!.creditBalance

    /*
     * 3. Stamp balance_after — lets the history view render running balances
     *    without window functions, and is a quick reconciliation cross-check.
     */
    const [stampedToken] = await tx
      .update(creditTokens)
      .set({ balanceAfter: newBalance, updatedAt: new Date() })
      .where(eq(creditTokens.id, insertedToken.id))
      .returning()

    return {
      inserted: true,
      token: stampedToken ?? { ...insertedToken, balanceAfter: newBalance },
      balanceAfter: newBalance,
    }
  })
}

/**
 * Fast read path — single PK lookup of the cached running balance.
 * Returns `null` when the user does not exist (callers decide how that
 * maps to their domain — usually 404).
 */
export async function getCachedBalance(userId: string): Promise<number | null> {
  const db = getDb()
  const [row] = await db
    .select({ balance: users.creditBalance })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1)
  return row ? row.balance : null
}

/**
 * Fast read path — `(creditBalance, reservedCredits, available)`. Drives
 * the diagram's "Check balance: available ≥ reserve?" decision and the
 * navbar's live counter.
 */
export async function getWalletSummary(userId: string): Promise<{
  creditBalance: number
  reservedCredits: number
  available: number
} | null> {
  const db = getDb()
  const [row] = await db
    .select({
      creditBalance: users.creditBalance,
      reservedCredits: users.reservedCredits,
    })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1)
  if (!row) return null
  return {
    creditBalance: row.creditBalance,
    reservedCredits: row.reservedCredits,
    available: row.creditBalance - row.reservedCredits,
  }
}

/**
 * Controlled status transition for a previously-inserted token row.
 *
 * Use cases:
 *   - `expired`: expiry sweep flips an `active` row to `expired` after writing
 *     an offsetting `expiry` debit (the debit is the real balance change).
 *   - `refunded` / `reversed`: an admin or webhook flips the original purchase
 *     row's status after writing the refund/reversal debit.
 *
 * This is **the only** non-balance-affecting UPDATE we allow on `credit_tokens`
 * — purely metadata, never amount. The balance change always happens via
 * `appendLedger()` writing a new row.
 */
export async function markTokenStatus(
  tokenId: string,
  status: CreditTokenStatus,
): Promise<CreditTokenRow | null> {
  const db = getDb()
  const [row] = await db
    .update(creditTokens)
    .set({ status, updatedAt: new Date() })
    .where(eq(creditTokens.id, tokenId))
    .returning()
  return row ?? null
}
