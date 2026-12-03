/**
 * Credit Management Engine — public service facade.
 *
 * This is the API the rest of the app should import. It wraps `ledger.ts`
 * with input validation, business rules, and convenience read helpers.
 *
 * Responsibilities split:
 *   - `ledger.ts`     → atomic SQL writer (one row, balance update, guards).
 *   - `reservations.ts` → AI session reserve/settle (uses `appendLedger`).
 *   - `credits.ts`    → everything else (purchase, refund, admin, expiry,
 *                        balance & history reads). USE THIS FROM APP CODE.
 *   - `pricing.ts`    → pure tokens→credits math.
 *
 * Sign convention (must match across the codebase):
 *   - INCOMING (positive amount): `purchase`, `bonus`, `promotional`,
 *     `referral`, `subscription_grant`, `refund`, positive `adjustment`.
 *   - OUTGOING (negative amount): `usage`, `expiry`, negative `adjustment`,
 *     reversal of a previous credit.
 *
 * `addCredits` / `deductCredits` accept positive numbers and apply the
 * sign internally — so callers never have to think about it.
 */
import { and, desc, eq, gt, lt, sql } from "drizzle-orm"

import { getDb } from "@/server/db/client"
import {
  type CreditSource,
  type CreditTokenRow,
  CREDIT_SOURCES,
  CREDIT_TRANSACTION_TYPES,
  creditTokens,
  type CreditTransactionType,
  users,
} from "@/server/db/schema"

import {
  appendLedger,
  getCachedBalance,
  getWalletSummary,
  isLedgerError,
  LedgerError,
  markTokenStatus,
} from "./ledger"

export class CreditsError extends Error {
  readonly code:
    | "INSUFFICIENT_FUNDS"
    | "USER_NOT_FOUND"
    | "TOKEN_NOT_FOUND"
    | "ALREADY_REFUNDED"
    | "INVALID"
    | "DB"

  constructor(code: CreditsError["code"], message: string) {
    super(message)
    this.code = code
    this.name = "CreditsError"
  }
}

export function isCreditsError(e: unknown): e is CreditsError {
  return e instanceof CreditsError
}

function mapLedgerError(err: unknown): never {
  if (isLedgerError(err)) {
    if (err.code === "INSUFFICIENT_FUNDS") {
      throw new CreditsError("INSUFFICIENT_FUNDS", err.message)
    }
    if (err.code === "USER_NOT_FOUND") {
      throw new CreditsError("USER_NOT_FOUND", err.message)
    }
    if (err.code === "DUPLICATE") {
      // Duplicate idempotency keys are surfaced as INVALID — the caller
      // built a non-unique key, which is a code bug worth catching.
      throw new CreditsError("INVALID", err.message)
    }
    if (err.code === "INVALID") {
      throw new CreditsError("INVALID", err.message)
    }
    throw new CreditsError("DB", err.message)
  }
  throw err as Error
}

function validateAmount(amount: number, label: string): void {
  if (!Number.isInteger(amount) || amount <= 0) {
    throw new CreditsError(
      "INVALID",
      `${label} must be a positive integer (got ${amount})`,
    )
  }
}

function validateSource(source: string): asserts source is CreditSource {
  if (!CREDIT_SOURCES.includes(source as CreditSource)) {
    throw new CreditsError("INVALID", `Unknown credit source: ${source}`)
  }
}

function validateTransactionType(
  type: string,
): asserts type is CreditTransactionType {
  if (!CREDIT_TRANSACTION_TYPES.includes(type as CreditTransactionType)) {
    throw new CreditsError("INVALID", `Unknown transaction type: ${type}`)
  }
}

// ---------------------------------------------------------------------------
// Read helpers
// ---------------------------------------------------------------------------

export interface BalanceSummary {
  /** Sum of all settled credit movements (cached on `users.credit_balance`). */
  creditBalance: number
  /** Sum of all in-flight session holds (`users.reserved_credits`). */
  reservedCredits: number
  /** What the user can spend right now (`creditBalance - reservedCredits`). */
  available: number
}

export async function getBalance(userId: string): Promise<BalanceSummary> {
  const summary = await getWalletSummary(userId)
  if (!summary) {
    throw new CreditsError("USER_NOT_FOUND", `Unknown userId ${userId}`)
  }
  return summary
}

/** Tiny helper for "do they have at least N credits available?" without the wrap. */
export async function hasAvailable(
  userId: string,
  amount: number,
): Promise<boolean> {
  const summary = await getWalletSummary(userId)
  if (!summary) return false
  return summary.available >= amount
}

export async function getCachedBalanceFast(
  userId: string,
): Promise<number | null> {
  return getCachedBalance(userId)
}

export interface HistoryQuery {
  userId: string
  /** Default 50, max 200. */
  limit?: number
  /** ISO cursor — return rows with `created_at < cursor` (descending paging). */
  cursor?: string
  /** Optional filter on transaction type. */
  type?: CreditTransactionType
}

export interface HistoryPage {
  items: CreditTokenRow[]
  /** Pass back as `cursor` to fetch the next page. */
  nextCursor: string | null
}

export async function getHistory(query: HistoryQuery): Promise<HistoryPage> {
  const limit = Math.min(Math.max(query.limit ?? 50, 1), 200)
  const db = getDb()

  const conditions = [eq(creditTokens.userId, query.userId)]
  if (query.cursor) {
    const cursorDate = new Date(query.cursor)
    if (!Number.isFinite(cursorDate.getTime())) {
      throw new CreditsError("INVALID", "cursor must be ISO timestamp")
    }
    conditions.push(lt(creditTokens.createdAt, cursorDate))
  }
  if (query.type) {
    validateTransactionType(query.type)
    conditions.push(eq(creditTokens.transactionType, query.type))
  }

  const rows = await db
    .select()
    .from(creditTokens)
    .where(and(...conditions))
    .orderBy(desc(creditTokens.createdAt), desc(creditTokens.id))
    .limit(limit + 1)

  const hasMore = rows.length > limit
  const items = hasMore ? rows.slice(0, limit) : rows
  const nextCursor = hasMore
    ? items[items.length - 1]!.createdAt.toISOString()
    : null

  return { items, nextCursor }
}

// ---------------------------------------------------------------------------
// Write helpers — high-level operations
// ---------------------------------------------------------------------------

export interface AddCreditsInput {
  userId: string
  amount: number
  transactionType: CreditTransactionType
  source: CreditSource
  /** REQUIRED — protects against double-credit on webhook/retry. */
  idempotencyKey: string
  expiresAt?: Date | null
  referenceId?: string | null
  description?: string | null
  metadata?: CreditTokenRow["metadata"] | null
}

export interface CreditWriteResult {
  inserted: boolean
  token: CreditTokenRow
  balanceAfter: number
}

/**
 * Add credits to a user (purchase, bonus, referral, subscription grant,
 * positive admin adjustment).
 *
 * Idempotent on `(userId, idempotencyKey)`. Recommended key shapes:
 *   - Stripe: `purchase:stripe_evt:{event.id}`
 *   - Bonus: `bonus:{campaign}:{userId}`
 *   - Admin: `admin:{ticketId}` or `admin:{adminUserId}:{nanoid}`
 */
export async function addCredits(
  input: AddCreditsInput,
): Promise<CreditWriteResult> {
  validateAmount(input.amount, "amount")
  validateSource(input.source)
  validateTransactionType(input.transactionType)

  if (input.transactionType === "usage" || input.transactionType === "expiry") {
    throw new CreditsError(
      "INVALID",
      `addCredits does not accept transactionType=${input.transactionType}; use deductCredits`,
    )
  }

  try {
    return await appendLedger({
      userId: input.userId,
      amount: input.amount,
      transactionType: input.transactionType,
      source: input.source,
      idempotencyKey: input.idempotencyKey,
      expiresAt: input.expiresAt ?? null,
      referenceId: input.referenceId ?? null,
      description: input.description ?? null,
      metadata: input.metadata ?? null,
    })
  } catch (err) {
    mapLedgerError(err)
  }
}

export interface DeductCreditsInput {
  userId: string
  amount: number
  /** Defaults to `usage`; admin can pass `adjustment` for negative-only adjustments. */
  transactionType?: CreditTransactionType
  /** Defaults to `system`. */
  source?: CreditSource
  idempotencyKey: string
  referenceId?: string | null
  description?: string | null
  metadata?: CreditTokenRow["metadata"] | null
}

/**
 * Deduct credits — generic non-session debit. For AI session debits, use
 * `settleSession()` from `reservations.ts`; that path does the reserve/release
 * dance correctly.
 */
export async function deductCredits(
  input: DeductCreditsInput,
): Promise<CreditWriteResult> {
  validateAmount(input.amount, "amount")
  const transactionType = input.transactionType ?? "usage"
  const source = input.source ?? "system"
  validateSource(source)
  validateTransactionType(transactionType)

  if (
    !["usage", "adjustment", "expiry"].includes(transactionType)
  ) {
    throw new CreditsError(
      "INVALID",
      `deductCredits does not accept transactionType=${transactionType}`,
    )
  }

  try {
    return await appendLedger({
      userId: input.userId,
      amount: -input.amount,
      transactionType,
      source,
      idempotencyKey: input.idempotencyKey,
      referenceId: input.referenceId ?? null,
      description: input.description ?? null,
      metadata: input.metadata ?? null,
    })
  } catch (err) {
    mapLedgerError(err)
  }
}

export interface RefundCreditsInput {
  /** The original purchase/bonus row being refunded. */
  originalTokenId: string
  /**
   * Amount to refund (must be ≤ original.amount). Partial refunds supported.
   */
  amount: number
  /**
   * Optional override for the idempotency key. Default:
   * `refund:{originalTokenId}` for full refunds, or
   * `refund:{originalTokenId}:{amount}` for partials. If you anticipate
   * multiple partial refunds against the same token, pass a stable
   * caller-supplied key (e.g. Stripe charge id).
   */
  idempotencyKey?: string
  description?: string | null
  metadata?: CreditTokenRow["metadata"] | null
}

/**
 * Refund a previously-credited row. Implementation:
 *   1. Insert a new ledger row with `transactionType=refund`, negative amount.
 *      (The user's balance goes DOWN — they got a refund of fiat, so we
 *      take back the credits.)
 *   2. Flip the original row's status to `refunded` (full) or leave `active`
 *      (partial — admin tooling can read SUM(refunds against original) to
 *      know how much remains).
 *
 * Does NOT issue the fiat refund — that's Stripe's job. This only adjusts
 * the credit ledger to match what Stripe already did.
 */
export async function refundCredits(
  input: RefundCreditsInput,
): Promise<CreditWriteResult> {
  validateAmount(input.amount, "amount")

  const db = getDb()
  const [original] = await db
    .select()
    .from(creditTokens)
    .where(eq(creditTokens.id, input.originalTokenId))
    .limit(1)

  if (!original) {
    throw new CreditsError(
      "TOKEN_NOT_FOUND",
      `No credit_tokens row ${input.originalTokenId}`,
    )
  }
  if (original.amount <= 0) {
    throw new CreditsError(
      "INVALID",
      "Cannot refund a debit row; only credits can be refunded",
    )
  }
  if (input.amount > original.amount) {
    throw new CreditsError(
      "INVALID",
      `Refund ${input.amount} exceeds original ${original.amount}`,
    )
  }
  if (original.status === "refunded") {
    throw new CreditsError(
      "ALREADY_REFUNDED",
      `Token ${original.id} already fully refunded`,
    )
  }

  const idempotencyKey =
    input.idempotencyKey ??
    (input.amount === original.amount
      ? `refund:${original.id}`
      : `refund:${original.id}:${input.amount}`)

  let result: CreditWriteResult
  try {
    result = await appendLedger({
      userId: original.userId,
      amount: -input.amount,
      transactionType: "refund",
      source: original.source,
      idempotencyKey,
      referenceId: original.id,
      description:
        input.description ??
        `Refund of ${input.amount} credits from ${original.transactionType}`,
      metadata: {
        originalTokenId: original.id,
        originalAmount: original.amount,
        partial: input.amount < original.amount,
        ...(input.metadata ?? {}),
      },
    })
  } catch (err) {
    mapLedgerError(err)
  }

  // Flip status only on a fresh insert + only when it's a full refund. A
  // duplicate refund call (idempotent collapse) leaves status alone.
  if (result.inserted && input.amount === original.amount) {
    await markTokenStatus(original.id, "refunded")
  }

  return result
}

export interface AdjustCreditsInput {
  userId: string
  /** Signed: +5 grants 5, -5 deducts 5. */
  delta: number
  idempotencyKey: string
  description?: string | null
  metadata?: CreditTokenRow["metadata"] | null
}

/**
 * Manual admin adjustment. Use sparingly — auditable.
 */
export async function adjustCredits(
  input: AdjustCreditsInput,
): Promise<CreditWriteResult> {
  if (!Number.isInteger(input.delta) || input.delta === 0) {
    throw new CreditsError(
      "INVALID",
      `delta must be a non-zero integer (got ${input.delta})`,
    )
  }

  try {
    return await appendLedger({
      userId: input.userId,
      amount: input.delta,
      transactionType: "adjustment",
      source: "admin",
      idempotencyKey: input.idempotencyKey,
      description: input.description ?? null,
      metadata: input.metadata ?? null,
    })
  } catch (err) {
    mapLedgerError(err)
  }
}

// ---------------------------------------------------------------------------
// Expiry sweep
// ---------------------------------------------------------------------------

export interface ExpireDueCreditsResult {
  expiredCount: number
  totalCreditsExpired: number
}

/**
 * Cron-callable: expire all `active` credit rows whose `expires_at` has
 * passed. For each, write a `transactionType=expiry` debit equal to the
 * remaining amount and flip the original row to `expired`. Reconciliation:
 * after this runs, no `active` row should have `expires_at < now()`.
 *
 * Idempotent — `expiry:{tokenId}` keys collapse re-runs to no-ops.
 *
 * NOTE: this currently expires the *full* original amount. Partial
 * consumption tracking against an expiring grant requires a `grant_id`
 * column on usage rows; that's a future enhancement (Step 9 / migration
 * 0019). For now, all expiry-eligible rows are bonus/promotional grants
 * which are spent FIFO against the cached balance.
 */
export async function expireDueCredits(
  now: Date = new Date(),
): Promise<ExpireDueCreditsResult> {
  const db = getDb()

  const due = await db
    .select()
    .from(creditTokens)
    .where(
      and(
        eq(creditTokens.status, "active"),
        gt(creditTokens.amount, 0),
        sql`${creditTokens.expiresAt} IS NOT NULL`,
        lt(creditTokens.expiresAt, now),
      ),
    )
    .limit(500)

  if (due.length === 0) {
    return { expiredCount: 0, totalCreditsExpired: 0 }
  }

  let expiredCount = 0
  let totalExpired = 0

  for (const row of due) {
    try {
      const result = await appendLedger({
        userId: row.userId,
        amount: -row.amount,
        transactionType: "expiry",
        source: row.source,
        idempotencyKey: `expiry:${row.id}`,
        referenceId: row.id,
        description: `Expiry of ${row.amount} credits granted on ${row.createdAt.toISOString()}`,
        metadata: { originalTokenId: row.id, expiresAt: row.expiresAt },
      })
      if (result.inserted) {
        await markTokenStatus(row.id, "expired")
        expiredCount += 1
        totalExpired += row.amount
      }
    } catch (err) {
      if (isLedgerError(err) && err.code === "INSUFFICIENT_FUNDS") {
        // Wallet was already drained by usage — credit was effectively spent
        // before expiry. Just flip the status; no debit needed.
        await markTokenStatus(row.id, "expired")
        expiredCount += 1
        continue
      }
      console.warn("[credits] expireDueCredits failed for token", row.id, err)
    }
  }

  return { expiredCount, totalCreditsExpired: totalExpired }
}

// ---------------------------------------------------------------------------
// Re-export the user-facing `users` table mutation to update the cached
// balance after a backfill. (App code shouldn't normally call this — it's
// for the migration / reconciliation script in Step 9.)
// ---------------------------------------------------------------------------

export async function recomputeCachedBalance(userId: string): Promise<number> {
  const db = getDb()
  const [{ sum } = { sum: 0 }] = await db
    .select({
      sum: sql<number>`COALESCE(SUM(${creditTokens.amount}), 0)::int`,
    })
    .from(creditTokens)
    .where(eq(creditTokens.userId, userId))

  await db
    .update(users)
    .set({ creditBalance: sum, creditBalanceUpdatedAt: new Date() })
    .where(eq(users.id, userId))

  return sum
}

// Re-exports so app code only needs `from "@/server/billing/credits"`.
export { LedgerError, isLedgerError }
