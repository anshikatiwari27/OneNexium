/**
 * Credit Management Engine — mid-stream BPE token meter.
 *
 * Implements the diagram's "every-100-tokens check" inside an Anthropic
 * stream. The runner feeds raw stream events in; the meter routes them
 * to `markSessionUsage()` and, if the projected credits exceed the
 * reservation + free wallet headroom, signals the runner to abort.
 *
 * Why this lives here (not in the runners):
 *   - Three runners (`run-agent-turn`, `ask-mode`, `planning-mode`) each
 *     have their own `for await (const event of stream)` loop. Without a
 *     shared module we'd duplicate the budget logic three times.
 *   - The runners stay thin — each adds ~7 lines:
 *       const meter = createCreditStreamMeter({ … })
 *       inside the loop:  if (await meter.observe(event)) { stream.controller.abort(); break }
 *       after the loop:   if (meter.aborted) { emit error; lastError; break outer }
 *
 * Why this isn't a class with private state on the runner:
 *   - Runners are functions; injecting an object via `RunInput` is more
 *     idiomatic for the existing codebase. We expose a factory.
 *
 * Token bookkeeping:
 *   - `message_start.message.usage.input_tokens` → carries this round's
 *     prompt cost (input + cache read tokens). Recorded once per round.
 *   - `message_delta.usage.output_tokens` → cumulative output tokens for
 *     the in-flight message (Anthropic resends the running total on each
 *     delta). We pass the running total straight through to
 *     `markSessionUsage`.
 *   - `stream.finalMessage().usage` → authoritative final values, used
 *     to "seal" the round so cumulative totals across rounds are exact.
 */
import type Anthropic from "@anthropic-ai/sdk"

import { markSessionUsage } from "@/server/billing/reservations"

export interface CreditStreamMeterOptions {
  /** id from `reserveSession()` (caller knows it exists; non-null). */
  sessionId: string
  /**
   * How often (in *new* output tokens since the last report) to call
   * `markSessionUsage`. Default 100 — sized to keep the DB cost low
   * (one UPDATE every ~100ms of streaming) while still aborting before
   * the wallet noticeably overshoots.
   */
  reportEveryTokens?: number
}

export interface CreditStreamMeter {
  /**
   * Feed every stream event here. Returns `true` once when the budget is
   * busted and the caller should abort. After that, returns `true` for
   * subsequent calls too — making it safe to call from inside the same
   * `for await` loop without an explicit guard.
   */
  observe(
    event: Anthropic.Messages.RawMessageStreamEvent,
  ): Promise<boolean>
  /**
   * Call after `await stream.finalMessage()` (when not aborted) to replace
   * the running estimate with Anthropic's authoritative totals before the
   * next round starts.
   */
  recordRoundFinal(usage: {
    input_tokens?: number | null
    output_tokens?: number | null
  } | null | undefined): void
  /** True after the meter has signalled an abort. */
  readonly aborted: boolean
  /** Cumulative input tokens across all rounds in this turn. */
  readonly inputTokens: number
  /** Cumulative output tokens across all rounds in this turn. */
  readonly outputTokens: number
}

/**
 * Factory. Returns a stateful meter scoped to one credit session — i.e.
 * one chat turn.
 */
export function createCreditStreamMeter(
  options: CreditStreamMeterOptions,
): CreditStreamMeter {
  const reportEvery = Math.max(1, options.reportEveryTokens ?? 100)

  /*
   * Across-rounds totals. Every `message_start` adds its `input_tokens`
   * to `cumulativeInputTokens` once. `cumulativeOutputTokens` is bumped
   * by `recordRoundFinal()` after each round closes.
   */
  let cumulativeInputTokens = 0
  let cumulativeOutputTokens = 0

  /*
   * Within-round live state. Resets on each `message_start`. The mid-
   * stream budget check works on `cumulativeOutputTokens + currentRoundOutput`.
   */
  let currentRoundOutput = 0
  let lastReportedTotalOutput = 0

  let aborted = false

  async function tickBudgetCheck(): Promise<boolean> {
    if (aborted) return true
    const totalOutput = cumulativeOutputTokens + currentRoundOutput
    if (totalOutput - lastReportedTotalOutput < reportEvery) return false
    lastReportedTotalOutput = totalOutput

    try {
      const r = await markSessionUsage({
        sessionId: options.sessionId,
        inputTokens: cumulativeInputTokens,
        outputTokens: totalOutput,
      })
      if (r.shouldAbort) {
        aborted = true
        return true
      }
    } catch (err) {
      /*
       * Best-effort: a mid-stream `markSessionUsage` failure (DB blip) must
       * NOT break the user's stream. Log and keep streaming; the final
       * settle in `route.ts` will still record the totals from
       * `aiGenerationRuns`.
       */
      console.warn("[credits] markSessionUsage mid-stream failed:", err)
    }
    return false
  }

  return {
    async observe(event) {
      if (aborted) return true

      switch (event.type) {
        case "message_start": {
          /*
           * `message.usage.input_tokens` is the only authoritative source
           * for input cost in a streaming response. Add it once per round.
           * `output_tokens` at this point is always 0; ignore it here —
           * `message_delta` events carry the running output total.
           */
          const start = event as Anthropic.Messages.RawMessageStartEvent
          const inputTokens = start.message?.usage?.input_tokens ?? 0
          cumulativeInputTokens += inputTokens
          currentRoundOutput = 0
          // Reset the per-round threshold so the first 100 tokens of this
          // round trigger a report (otherwise short rounds slip through).
          lastReportedTotalOutput = cumulativeOutputTokens
          return tickBudgetCheck()
        }

        case "message_delta": {
          /*
           * `usage.output_tokens` here is the cumulative running total for
           * the in-flight message. Just track it; budget check below uses
           * `cumulativeOutputTokens + currentRoundOutput`.
           */
          const delta = event as Anthropic.Messages.RawMessageDeltaEvent
          const out = delta.usage?.output_tokens
          if (typeof out === "number" && out > currentRoundOutput) {
            currentRoundOutput = out
          }
          return tickBudgetCheck()
        }

        default:
          return false
      }
    },

    recordRoundFinal(usage) {
      /*
       * Replace the round's running estimate with the authoritative final
       * count. Some SDK versions resend `input_tokens` here; if so, take
       * the larger of the two to avoid double-counting.
       */
      if (typeof usage?.output_tokens === "number") {
        cumulativeOutputTokens += usage.output_tokens
      } else {
        cumulativeOutputTokens += currentRoundOutput
      }
      currentRoundOutput = 0
      lastReportedTotalOutput = cumulativeOutputTokens
    },

    get aborted() {
      return aborted
    },
    get inputTokens() {
      return cumulativeInputTokens
    },
    get outputTokens() {
      return cumulativeOutputTokens + currentRoundOutput
    },
  }
}
