/**
 * Credit Management Engine — AI chat reservation glue.
 *
 * Encapsulates the reserve / settle / release dance for `POST /api/ai/chat`
 * so the route stays readable. This is the only file the route imports
 * from billing; it picks the right model, sizes the hold, and translates
 * back into the route's plain-string outcome.
 *
 * Off-by-default: the route reads `creditsEngineEnabled()` from here. Until
 * an operator flips the flag, this whole module is a no-op for users.
 */
import { eq } from "drizzle-orm"

import { getDb } from "@/server/db/client"
import {
  aiGenerationRuns,
  type CreditAbortReason,
} from "@/server/db/schema"
import { selectModelForMode, type BuilderModeTier } from "@/server/ai/model-routing"

import {
  isReservationError,
  releaseSession,
  reserveSession,
  settleSession,
} from "@/server/billing/reservations"

/**
 * Read the engine flag fresh on every call so ops can flip it via env / SSM
 * without a redeploy. The cost (one env read) is negligible vs. the real
 * work below.
 */
export function creditsEngineEnabled(): boolean {
  const raw = process.env.CREDITS_ENGINE_ENABLED?.trim().toLowerCase()
  return raw === "1" || raw === "true" || raw === "yes"
}

/**
 * Heuristic input-token estimate for pre-flight reservation sizing.
 * `messages.countTokens` would be authoritative but adds a network hop on
 * every chat turn; the live mid-stream check (Step 6) corrects any drift
 * from this estimate.
 *
 * Derivation: ~4 chars/token for English-ish prose (Anthropic BPE), plus a
 * fixed allowance for the system prompt + history (~2.5k tokens) typical
 * of the builder agent.
 */
const SYSTEM_PROMPT_TOKEN_ALLOWANCE = 2_500
const CHARS_PER_TOKEN = 4

export function estimateInputTokens(userMessage: string): number {
  const messageTokens = Math.ceil(userMessage.length / CHARS_PER_TOKEN)
  return messageTokens + SYSTEM_PROMPT_TOKEN_ALLOWANCE
}

/**
 * Pessimistic output cap matching the agent's `max_tokens` (16k for builder,
 * 1k for ask). The reservation is sized for the worst case so a long answer
 * cannot bust the wallet — overshoot is detected mid-stream by Step 6.
 */
const MAX_OUTPUT_TOKENS = 16_384

export interface ReserveChatInput {
  userId: string
  /** Already-resolved chat mode (`asking` | `planning` | `building` | …). */
  mode: BuilderModeTier
  /** Stable per-turn id — also used as the `aiRunId` link target. */
  turnId: string
  /** The user's outgoing message, used for tier selection + token sizing. */
  message: string
  /** Optional Langfuse / OTel trace id stamped on the session. */
  traceId?: string | null
}

export type ReserveChatResult =
  | {
      ok: true
      /** id of the `credit_sessions` row to settle later. */
      sessionId: string
      /** Resolved Anthropic model id. */
      modelId: string
      /** What we held against the wallet. */
      reservedCredits: number
    }
  | {
      ok: false
      kind: "insufficient_funds"
      /** Human-readable upstream message. */
      message: string
    }
  | {
      ok: false
      kind: "engine_disabled"
    }
  | {
      ok: false
      kind: "internal"
      /** Something else went wrong; route logs and proceeds without a hold. */
      message: string
    }

/** Map the resolved chat mode to a `feature_key` for analytics + admin views. */
export function featureKeyForMode(mode: BuilderModeTier): string {
  return `ai.chat.${mode}`
}

/**
 * Pre-flight reservation. The route calls this AFTER auth / rate-limit /
 * dup-request checks and BEFORE creating the SSE stream.
 *
 * Returns `{ ok: false, kind: "engine_disabled" }` when the flag is off so
 * the caller falls through with the existing free-mode behaviour.
 */
export async function reserveForChat(
  input: ReserveChatInput,
): Promise<ReserveChatResult> {
  if (!creditsEngineEnabled()) {
    return { ok: false, kind: "engine_disabled" }
  }

  const { id: modelId } = await selectModelForMode(input.mode, input.message, [])

  try {
    const result = await reserveSession({
      userId: input.userId,
      featureKey: featureKeyForMode(input.mode),
      modelId,
      inputTokens: estimateInputTokens(input.message),
      maxOutputTokens: MAX_OUTPUT_TOKENS,
      idempotencyKey: `ai_chat:${input.turnId}`,
      aiRunId: null, // linked after the runner creates its `aiGenerationRuns` row
      traceId: input.traceId ?? null,
      metadata: { reservationModel: "max_tokens" },
    })
    return {
      ok: true,
      sessionId: result.session.id,
      modelId,
      reservedCredits: result.reservedCredits,
    }
  } catch (err) {
    if (isReservationError(err) && err.code === "INSUFFICIENT_FUNDS") {
      return { ok: false, kind: "insufficient_funds", message: err.message }
    }
    console.error("[credits] reserveForChat failed:", err)
    return {
      ok: false,
      kind: "internal",
      message: err instanceof Error ? err.message : "reservation failed",
    }
  }
}

/**
 * Final settle. Reads the actual token totals from `aiGenerationRuns` (set by
 * the runner) when available, then closes the credit session. Always safe to
 * call from a `finally`; idempotent for retries.
 *
 * `runId` is null when:
 *   - the runner threw before inserting its row, OR
 *   - the runner never ran (rare path: API key missing AFTER we reserved).
 * In both cases we settle with 0 tokens — i.e. release the hold, no charge.
 *
 * `lastError` (when provided) is mapped to `credit_sessions.abort_reason` so
 * admin tooling and analytics can distinguish a normal stream from one cut
 * short by mid-stream credit exhaustion.
 */
export interface SettleChatInput {
  sessionId: string
  /** `aiGenerationRuns.id` returned by the runner; null = no usage to bill. */
  runId: string | null
  /** When set, the session closes as `aborted` instead of `settled`. */
  abortReason?: CreditAbortReason | null
  /** Runner's `AgentTurnResult.lastError`; lets us derive `abortReason`. */
  lastError?: string | null
}

export async function settleForChat(input: SettleChatInput): Promise<void> {
  let inputTokens = 0
  let outputTokens = 0

  if (input.runId) {
    try {
      const db = getDb()
      const [row] = await db
        .select({
          inputTokens: aiGenerationRuns.inputTokens,
          outputTokens: aiGenerationRuns.outputTokens,
        })
        .from(aiGenerationRuns)
        .where(eq(aiGenerationRuns.id, input.runId))
        .limit(1)
      if (row) {
        inputTokens = row.inputTokens
        outputTokens = row.outputTokens
      }
    } catch (err) {
      // Non-fatal — settle as best-effort with the zero defaults.
      console.error("[credits] failed to read run tokens for settle:", err)
    }
  }

  const resolvedAbort: CreditAbortReason | null =
    input.abortReason ??
    (input.lastError === "credit_exhausted" ? "credit_exhausted" : null)

  try {
    await settleSession({
      sessionId: input.sessionId,
      inputTokens,
      outputTokens,
      ...(resolvedAbort ? { abortReason: resolvedAbort } : {}),
    })
  } catch (err) {
    console.error("[credits] settleForChat failed:", err)
  }
}

/**
 * Convenience: when the reservation was made but the route then errors out
 * BEFORE the runner ever started (rare — but e.g. a sudden ANTHROPIC_API_KEY
 * disappearance). Releases the hold without writing a debit.
 */
export async function releaseForChat(
  sessionId: string,
  reason: CreditAbortReason,
): Promise<void> {
  try {
    await releaseSession({ sessionId, reason })
  } catch (err) {
    console.error("[credits] releaseForChat failed:", err)
  }
}
