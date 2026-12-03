/**
 * Credit Management Engine — reservation lane.
 *
 * Implements the diagram's pre-flight → live → settle flow for AI sessions:
 *
 *   POST /api/ai/chat
 *     │
 *     ├─► reserveSession()              [SELECT … FOR UPDATE on users]
 *     │     ├─ available = balance - reserved
 *     │     ├─ check available ≥ priceReservation()
 *     │     ├─ users.reserved_credits += hold      ← hold, no debit yet
 *     │     └─ INSERT credit_sessions(active)
 *     │
 *     ├─► [stream]
 *     │     └─ every-100-output-tokens loop calls markSessionUsage() and
 *     │        checks `available + reserved >= priced.credits` → if not,
 *     │        abort with reason=credit_exhausted.
 *     │
 *     └─► finally
 *           ├─ settleSession() — releases hold + writes the actual debit
 *           │  to credit_tokens via appendLedger() (idempotent on session id).
 *           └─ on early failure (no tokens billed): releaseSession() —
 *              just removes the hold, no ledger row.
 *
 * Concurrency:
 *   - Reservation update uses `SELECT ... FOR UPDATE` on the user row, so
 *     two concurrent reservations on the same wallet are serialized.
 *   - The non-negative-balance invariant is enforced both here (against
 *     `balance - reserved >= 0` post-hold) and in the ledger writer
 *     (`balance + amount >= 0`).
 *   - All settlement writes are idempotent: the credit_sessions row's
 *     unique `(user_id, idempotency_key)` makes reservation idempotent;
 *     the appendLedger call in settle uses `usage:session:{sessionId}`
 *     as its key, so re-running settle (e.g. in a retry'd `finally`)
 *     collapses to a single debit.
 */
import { and, eq, lt, sql } from "drizzle-orm"

import { getDb } from "@/server/db/client"
import {
  type CreditAbortReason,
  type CreditSessionRow,
  creditSessions,
  users,
} from "@/server/db/schema"

import { appendLedger, isLedgerError, LedgerError } from "./ledger"
import { priceReservation, priceUsage, type PricedSpend } from "./pricing"

export class ReservationError extends Error {
  readonly code:
    | "INSUFFICIENT_FUNDS"
    | "USER_NOT_FOUND"
    | "SESSION_NOT_FOUND"
    | "SESSION_ALREADY_FINAL"
    | "DUPLICATE"
    | "INVALID"

  constructor(code: ReservationError["code"], message: string) {
    super(message)
    this.code = code
    this.name = "ReservationError"
  }
}

export function isReservationError(e: unknown): e is ReservationError {
  return e instanceof ReservationError
}

// ---------------------------------------------------------------------------
// reserveSession — pre-flight
// ---------------------------------------------------------------------------

const DEFAULT_RESERVATION_TTL_MS = 15 * 60_000 // 15 min stuck-session safety window

export interface ReserveSessionInput {
  userId: string
  /** e.g. `ai.chat`, `ai.builder.plan` — appears in metadata for analytics. */
  featureKey: string
  modelId: string
  /** Tokens already in the prompt (from `messages.countTokens`). */
  inputTokens: number
  /** Worst-case output cap — usually the model's `max_tokens`. */
  maxOutputTokens: number
  /**
   * Stable idempotency key. By convention `ai_run:{aiRunId}` so a retry of
   * `POST /api/ai/chat` for the same run reuses the same hold.
   */
  idempotencyKey: string
  aiRunId?: string | null
  traceId?: string | null
  /** Default 15 min from now; override for long-running builder jobs. */
  ttlMs?: number
  metadata?: CreditSessionRow["metadata"] | null
}

export interface ReserveSessionResult {
  session: CreditSessionRow
  /** What we held against the wallet. */
  reservedCredits: number
  /** Snapshot of pricing config at reservation time. */
  pricing: PricedSpend
  /** Whether this call placed a *new* hold (false = idempotent re-run). */
  created: boolean
  /** Available balance immediately after the hold (`balance - reserved`). */
  availableAfter: number
}

/**
 * ACID pre-flight reservation. Returns `INSUFFICIENT_FUNDS` if the wallet
 * cannot cover the worst-case cost; the API layer maps that to HTTP 402.
 */
export async function reserveSession(
  input: ReserveSessionInput,
): Promise<ReserveSessionResult> {
  if (input.inputTokens < 0 || input.maxOutputTokens <= 0) {
    throw new ReservationError(
      "INVALID",
      "inputTokens >= 0 and maxOutputTokens > 0 required",
    )
  }
  if (!input.idempotencyKey.trim()) {
    throw new ReservationError("INVALID", "idempotencyKey is required")
  }

  const pricing = priceReservation({
    modelId: input.modelId,
    inputTokens: input.inputTokens,
    maxOutputTokens: input.maxOutputTokens,
  })
  const hold = pricing.credits

  const expiresAt = new Date(Date.now() + (input.ttlMs ?? DEFAULT_RESERVATION_TTL_MS))

  const db = getDb()
  return db.transaction(async (tx) => {
    /*
     * 1. Lock the user row so we can read-then-write balance/reserved without
     *    a second concurrent reservation racing past the available check.
     */
    const lockedRows = await tx
      .select({
        id: users.id,
        creditBalance: users.creditBalance,
        reservedCredits: users.reservedCredits,
      })
      .from(users)
      .where(eq(users.id, input.userId))
      .for("update")
      .limit(1)
    const locked = lockedRows[0]
    if (!locked) {
      throw new ReservationError("USER_NOT_FOUND", `Unknown userId ${input.userId}`)
    }

    /*
     * 2. Idempotent session insert. Conflict ⇒ either
     *    (a) someone retried the same call: return the existing active row
     *        without double-charging the hold, OR
     *    (b) the session was already settled/aborted: return as final.
     */
    const insertedRows = await tx
      .insert(creditSessions)
      .values({
        userId: input.userId,
        featureKey: input.featureKey,
        modelId: input.modelId,
        reservedCredits: hold,
        idempotencyKey: input.idempotencyKey,
        aiRunId: input.aiRunId ?? null,
        traceId: input.traceId ?? null,
        expiresAt,
        metadata: {
          ...(input.metadata ?? {}),
          bufferBps: pricing.config.bufferBps,
          reservationModel: "max_tokens",
        },
      })
      .onConflictDoNothing({
        target: [creditSessions.userId, creditSessions.idempotencyKey],
      })
      .returning()

    if (insertedRows.length === 0) {
      const [existing] = await tx
        .select()
        .from(creditSessions)
        .where(
          and(
            eq(creditSessions.userId, input.userId),
            eq(creditSessions.idempotencyKey, input.idempotencyKey),
          ),
        )
        .limit(1)
      if (!existing) {
        throw new ReservationError("INVALID", "Idempotency conflict but no row found")
      }
      return {
        session: existing,
        reservedCredits: existing.reservedCredits,
        pricing,
        created: false,
        availableAfter: locked.creditBalance - locked.reservedCredits,
      }
    }
    const session = insertedRows[0]!

    /*
     * 3. Hold check + write. `available = balance - reserved` must cover the
     *    new hold *after* this reservation's own delta is applied — that's
     *    the invariant tested on the WHERE.
     */
    const updated = await tx
      .update(users)
      .set({
        reservedCredits: sql`${users.reservedCredits} + ${hold}`,
        creditBalanceUpdatedAt: new Date(),
      })
      .where(
        and(
          eq(users.id, input.userId),
          sql`${users.creditBalance} - (${users.reservedCredits} + ${hold}) >= 0`,
        ),
      )
      .returning({
        creditBalance: users.creditBalance,
        reservedCredits: users.reservedCredits,
      })

    if (updated.length === 0) {
      throw new ReservationError(
        "INSUFFICIENT_FUNDS",
        `Wallet ${input.userId} cannot cover reservation of ${hold} credits`,
      )
    }
    const { creditBalance, reservedCredits } = updated[0]!

    return {
      session,
      reservedCredits: hold,
      pricing,
      created: true,
      availableAfter: creditBalance - reservedCredits,
    }
  })
}

// ---------------------------------------------------------------------------
// markSessionUsage — live counter (every-100-tokens hook)
// ---------------------------------------------------------------------------

export interface MarkSessionUsageInput {
  sessionId: string
  inputTokens: number
  outputTokens: number
  cacheReadTokens?: number
  cacheWriteTokens?: number
}

export interface MarkSessionUsageResult {
  /** Predicted final charge given current usage, in credits. */
  projectedCredits: number
  /** Hold placed up-front. */
  reservedCredits: number
  /**
   * `true` when projected exceeds reserved AND wallet has no spare capacity
   * to absorb the overshoot — caller MUST abort the stream.
   */
  shouldAbort: boolean
  /** Available wallet headroom (`balance - reserved`) at time of check. */
  availableHeadroom: number
}

/**
 * Mid-stream usage update. Lightweight: writes the running counters on the
 * session row, then asks "does the wallet still have headroom for the
 * projected final charge?"
 *
 * Caller (run-agent-turn.ts) invokes this every ~100 output tokens via the
 * stream's `message_delta.usage` events. When `shouldAbort === true` the
 * caller closes the stream and `settleSession()` runs in `finally` with
 * the partial usage — no money lost, no money over-spent.
 */
export async function markSessionUsage(
  input: MarkSessionUsageInput,
): Promise<MarkSessionUsageResult> {
  const db = getDb()

  const updated = await db
    .update(creditSessions)
    .set({
      inputTokens: input.inputTokens,
      outputTokens: input.outputTokens,
      cacheReadTokens: input.cacheReadTokens ?? 0,
      cacheWriteTokens: input.cacheWriteTokens ?? 0,
      usedCredits: 0, // recomputed below; we only persist tokens
    })
    .where(eq(creditSessions.id, input.sessionId))
    .returning()
  const session = updated[0]
  if (!session) {
    throw new ReservationError(
      "SESSION_NOT_FOUND",
      `No active session ${input.sessionId}`,
    )
  }

  const projected = priceUsage({
    modelId: session.modelId,
    inputTokens: input.inputTokens,
    outputTokens: input.outputTokens,
    cacheReadTokens: input.cacheReadTokens ?? 0,
    cacheWriteTokens: input.cacheWriteTokens ?? 0,
  })

  // Keep the live `used_credits` mirror up to date for navbar/UI polling.
  if (projected.credits !== session.usedCredits) {
    await db
      .update(creditSessions)
      .set({ usedCredits: projected.credits })
      .where(eq(creditSessions.id, input.sessionId))
  }

  const [wallet] = await db
    .select({
      creditBalance: users.creditBalance,
      reservedCredits: users.reservedCredits,
    })
    .from(users)
    .where(eq(users.id, session.userId))
    .limit(1)

  const availableHeadroom =
    (wallet?.creditBalance ?? 0) - (wallet?.reservedCredits ?? 0)

  /*
   * Abort decision:
   *   - If projected > reserved, we'll need extra credits at settle time.
   *   - Free headroom = balance - reserved (everything held, including
   *     this session's `reservedCredits`).
   *   - Overshoot = projected - reserved; bail if overshoot > headroom.
   */
  const overshoot = Math.max(0, projected.credits - session.reservedCredits)
  const shouldAbort = overshoot > availableHeadroom

  return {
    projectedCredits: projected.credits,
    reservedCredits: session.reservedCredits,
    shouldAbort,
    availableHeadroom,
  }
}

// ---------------------------------------------------------------------------
// settleSession — final debit
// ---------------------------------------------------------------------------

export interface SettleSessionInput {
  sessionId: string
  /** Final usage from the stream. */
  inputTokens: number
  outputTokens: number
  cacheReadTokens?: number
  cacheWriteTokens?: number
  /** When set, the session is closed as `aborted` with this reason. */
  abortReason?: CreditAbortReason | null
  /** Description recorded on the ledger row. */
  description?: string | null
  /** Extra metadata merged onto the ledger row. */
  metadata?: Record<string, unknown> | null
}

export interface SettleSessionResult {
  session: CreditSessionRow
  /** What we actually charged (>= 0). */
  chargedCredits: number
  /** What we held during the stream. */
  reservedCredits: number
  /** True when this is the call that closed the session (idempotent on retries). */
  closed: boolean
}

/**
 * Final settlement: release the hold, write the actual debit to the ledger,
 * mark the session terminal. Always called from a `finally` block in the
 * AI route — even on error/abort — so a session never leaks a permanent
 * `reserved_credits` hold.
 *
 * Idempotency: keyed on `usage:session:{sessionId}`. Re-runs (e.g. retried
 * `finally`) collapse to the same ledger row + same balance delta.
 *
 * Special cases:
 *   - `chargedCredits === 0` (provider failed before any tokens billed) →
 *     no ledger row; we just release the hold and mark the session
 *     `aborted` with the supplied reason. Wallet ends exactly where it
 *     started.
 *   - Settling an already-settled session is a no-op that returns the
 *     final state.
 */
export async function settleSession(
  input: SettleSessionInput,
): Promise<SettleSessionResult> {
  const db = getDb()

  // Snapshot the session first; we need its userId, hold size, and modelId
  // for pricing. We re-read inside the transaction with a lock for the
  // mutation step.
  const [snapshot] = await db
    .select()
    .from(creditSessions)
    .where(eq(creditSessions.id, input.sessionId))
    .limit(1)
  if (!snapshot) {
    throw new ReservationError(
      "SESSION_NOT_FOUND",
      `No session ${input.sessionId}`,
    )
  }

  if (snapshot.status !== "active") {
    return {
      session: snapshot,
      chargedCredits: snapshot.settledCredits ?? 0,
      reservedCredits: snapshot.reservedCredits,
      closed: false,
    }
  }

  const priced = priceUsage({
    modelId: snapshot.modelId,
    inputTokens: input.inputTokens,
    outputTokens: input.outputTokens,
    cacheReadTokens: input.cacheReadTokens ?? 0,
    cacheWriteTokens: input.cacheWriteTokens ?? 0,
  })
  const charge = priced.credits

  /*
   * Two-step settlement:
   *   (a) Release the hold and stamp the session terminal — ACID, locked.
   *   (b) Write the ledger debit (also ACID, also idempotent on its own key).
   *
   * Order matters: release-first means a duplicate `(b)` retry that fails
   * on its own idempotency key never has the hold to clean up — the wallet
   * is correct either way.
   */
  const releaseResult = await db.transaction(async (tx) => {
    const [active] = await tx
      .select()
      .from(creditSessions)
      .where(
        and(
          eq(creditSessions.id, input.sessionId),
          eq(creditSessions.status, "active"),
        ),
      )
      .for("update")
      .limit(1)

    if (!active) {
      // Lost the race to another settle attempt — return the latest snapshot.
      const [latest] = await tx
        .select()
        .from(creditSessions)
        .where(eq(creditSessions.id, input.sessionId))
        .limit(1)
      return { closed: false, session: latest ?? snapshot }
    }

    const updatedUsers = await tx
      .update(users)
      .set({
        reservedCredits: sql`GREATEST(0, ${users.reservedCredits} - ${active.reservedCredits})`,
        creditBalanceUpdatedAt: new Date(),
      })
      .where(eq(users.id, active.userId))
      .returning({ reservedCredits: users.reservedCredits })

    if (updatedUsers.length === 0) {
      throw new ReservationError(
        "USER_NOT_FOUND",
        `User ${active.userId} disappeared mid-settle`,
      )
    }

    const [closedSession] = await tx
      .update(creditSessions)
      .set({
        inputTokens: input.inputTokens,
        outputTokens: input.outputTokens,
        cacheReadTokens: input.cacheReadTokens ?? 0,
        cacheWriteTokens: input.cacheWriteTokens ?? 0,
        usedCredits: charge,
        settledCredits: charge,
        status: input.abortReason ? "aborted" : "settled",
        abortReason: input.abortReason ?? null,
        settledAt: new Date(),
      })
      .where(eq(creditSessions.id, active.id))
      .returning()

    return { closed: true, session: closedSession ?? active }
  })

  if (!releaseResult.closed || charge <= 0) {
    return {
      session: releaseResult.session,
      chargedCredits: charge,
      reservedCredits: snapshot.reservedCredits,
      closed: releaseResult.closed,
    }
  }

  /*
   * Ledger debit. This is the actual money movement; the hold above was just
   * a virtual lock against `users.reserved_credits`.
   */
  try {
    await appendLedger({
      userId: snapshot.userId,
      amount: -charge,
      transactionType: "usage",
      source: "system",
      idempotencyKey: `usage:session:${snapshot.id}`,
      referenceId: snapshot.aiRunId ?? snapshot.id,
      description:
        input.description ??
        `AI usage (${snapshot.featureKey}, ${snapshot.modelId})`,
      metadata: {
        sessionId: snapshot.id,
        featureKey: snapshot.featureKey,
        modelId: snapshot.modelId,
        inputTokens: input.inputTokens,
        outputTokens: input.outputTokens,
        cacheReadTokens: input.cacheReadTokens ?? 0,
        cacheWriteTokens: input.cacheWriteTokens ?? 0,
        pricing: {
          providerUsdMicros: priced.providerUsdMicros,
          bufferedUsdMicros: priced.bufferedUsdMicros,
          tier: priced.tier,
          ...priced.config,
        },
        ...(input.metadata ?? {}),
      },
    })
  } catch (err) {
    /*
     * Ledger write failed AFTER hold release — extremely rare. Don't try to
     * re-acquire the hold (race-prone). Surface the error so the caller can
     * log + alert; reconciliation script will catch the discrepancy.
     */
    if (isLedgerError(err) && err.code === "INSUFFICIENT_FUNDS") {
      // Wallet was drained by a parallel debit between release and debit.
      // Re-throw as reservation error so callers can map to 402.
      throw new ReservationError(
        "INSUFFICIENT_FUNDS",
        `Cannot debit ${charge} credits at settle: wallet drained`,
      )
    }
    throw err
  }

  return {
    session: releaseResult.session,
    chargedCredits: charge,
    reservedCredits: snapshot.reservedCredits,
    closed: true,
  }
}

// ---------------------------------------------------------------------------
// releaseSession — abort with no charge (stream errored before any usage)
// ---------------------------------------------------------------------------

export interface ReleaseSessionInput {
  sessionId: string
  reason: CreditAbortReason
}

export async function releaseSession(
  input: ReleaseSessionInput,
): Promise<SettleSessionResult> {
  return settleSession({
    sessionId: input.sessionId,
    inputTokens: 0,
    outputTokens: 0,
    abortReason: input.reason,
  })
}

// ---------------------------------------------------------------------------
// listActiveSessions — read helper for the navbar / "what's running?" UI
// ---------------------------------------------------------------------------

export interface ActiveSessionSummary {
  id: string
  featureKey: string
  modelId: string
  reservedCredits: number
  usedCredits: number
  inputTokens: number
  outputTokens: number
  startedAt: Date
  expiresAt: Date
  traceId: string | null
  aiRunId: string | null
}

/**
 * Returns currently-active credit sessions for a user. Drives the live
 * "spinner is consuming credits" UI hint. Cheap query — uses
 * `credit_sessions_user_status_idx`.
 */
export async function listActiveSessions(
  userId: string,
): Promise<ActiveSessionSummary[]> {
  const db = getDb()
  const rows = await db
    .select({
      id: creditSessions.id,
      featureKey: creditSessions.featureKey,
      modelId: creditSessions.modelId,
      reservedCredits: creditSessions.reservedCredits,
      usedCredits: creditSessions.usedCredits,
      inputTokens: creditSessions.inputTokens,
      outputTokens: creditSessions.outputTokens,
      startedAt: creditSessions.startedAt,
      expiresAt: creditSessions.expiresAt,
      traceId: creditSessions.traceId,
      aiRunId: creditSessions.aiRunId,
    })
    .from(creditSessions)
    .where(
      and(
        eq(creditSessions.userId, userId),
        eq(creditSessions.status, "active"),
      ),
    )
    .orderBy(creditSessions.startedAt)
    .limit(20)
  return rows
}

// ---------------------------------------------------------------------------
// linkSessionToRun — connect a reservation to its `ai_generation_runs` row
// ---------------------------------------------------------------------------

/**
 * Stamps `credit_sessions.ai_run_id` (and optionally `trace_id`) once the
 * runner has created its `ai_generation_runs` row. The route reserves
 * before the runner starts (so the run id doesn't exist yet); the runner
 * then calls this helper to backfill the link, which lets admin tooling
 * join `credit_sessions` ↔ `ai_generation_runs` ↔ `langfuse traces`
 * without guessing.
 *
 * Best-effort: a failure here MUST NOT take down the runner. The link is
 * for observability, not correctness.
 */
export async function linkSessionToRun(
  sessionId: string,
  aiRunId: string,
  traceId?: string | null,
): Promise<void> {
  const db = getDb()
  try {
    await db
      .update(creditSessions)
      .set({
        aiRunId,
        ...(traceId ? { traceId } : {}),
      })
      .where(eq(creditSessions.id, sessionId))
  } catch (err) {
    console.warn("[credits] linkSessionToRun failed (non-fatal):", err, {
      sessionId,
      aiRunId,
    })
  }
}

// ---------------------------------------------------------------------------
// expireStuckSessions — safety sweep
// ---------------------------------------------------------------------------

export interface ExpireStuckSessionsResult {
  expiredCount: number
  releasedCredits: number
}

/**
 * Cron-callable: closes any `active` session whose `expiresAt` has passed.
 * Releases its hold and marks it `expired`. Does NOT write a ledger debit
 * (zero usage was recorded). Idempotent: a second sweep finds no active
 * rows and is a no-op.
 *
 * Wire to a cron job (e.g. App Runner or Vercel cron) calling
 * `/api/internal/credits/expire-stuck` every minute. The endpoint will be
 * built in Step 9.
 */
export async function expireStuckSessions(
  now: Date = new Date(),
): Promise<ExpireStuckSessionsResult> {
  const db = getDb()

  const stuck = await db
    .select({
      id: creditSessions.id,
      userId: creditSessions.userId,
      reservedCredits: creditSessions.reservedCredits,
    })
    .from(creditSessions)
    .where(
      and(
        eq(creditSessions.status, "active"),
        lt(creditSessions.expiresAt, now),
      ),
    )
    .limit(500) // bounded; cron loops until empty

  if (stuck.length === 0) {
    return { expiredCount: 0, releasedCredits: 0 }
  }

  let released = 0
  for (const row of stuck) {
    try {
      await releaseSession({ sessionId: row.id, reason: "expired" })
      released += row.reservedCredits
    } catch (err) {
      // Best-effort sweep; log and continue. Reconciliation script will
      // catch any sessions that resist closure.
      console.warn("[credits] expireStuckSessions failed", row.id, err)
    }
  }

  return { expiredCount: stuck.length, releasedCredits: released }
}

// Re-exports so callers don't have to know the layering.
export { LedgerError, isLedgerError }
