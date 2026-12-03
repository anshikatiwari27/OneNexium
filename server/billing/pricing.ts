/**
 * Credit Management Engine — pricing module.
 *
 * Pure function: `(usage, modelId) → credits`. Used by:
 *   - Pre-flight reservation sizing (`reserveSession()`).
 *   - Mid-stream "every-100-tokens" exhaustion check (`run-agent-turn.ts`).
 *   - Final settle debit (`settleSession()`).
 *
 * Design:
 *   - Reuses `estimateCostCents()` from `server/ai/model-routing.ts` for the
 *     provider COGS (Anthropic list price). Single source of truth — when
 *     ops update list prices there, billing follows automatically.
 *   - Adds a `bufferBps` margin (default 1500 = +15%) so per-model COGS
 *     volatility does not cut into revenue.
 *   - Converts buffered USD cents → credits via `RETAIL_USD_PER_CREDIT`.
 *     Default $0.05 per credit (i.e. 1 credit = 5 cents). Tunable via
 *     `RETAIL_USD_PER_CREDIT_MICROS` env var without code change.
 *   - Floor at `MIN_CHARGE_CREDITS` (default 1) so a tiny answer is never
 *     billed as 0.
 *   - All math is integer where possible — no floating point in the hot
 *     path. USD micros = USD * 1e6 to avoid rounding drift.
 *
 * Versioning:
 *   - The current pricing inputs (`bufferBps`, `retailUsdPerCreditMicros`,
 *     `minChargeCredits`) are returned alongside the credits in `PricedSpend`
 *     so the ledger row's `metadata` can record exactly what was charged
 *     under what config. A future `credit_pricing_versions` table can replace
 *     these env-driven defaults without changing this module's signature.
 */
import { estimateCostCents, type ModelTier } from "@/server/ai/model-routing"
import { tierFromModelId } from "@/server/admin/ai-model-settings"

export interface UsageEvent {
  modelId: string
  inputTokens: number
  outputTokens: number
  /** Anthropic prompt-cache write/read tokens (priced differently upstream). */
  cacheWriteTokens?: number
  cacheReadTokens?: number
}

export interface PricedSpend {
  /** Credits to charge (always >= minChargeCredits when usage > 0). */
  credits: number
  /** Resolved tier for the model (`opus` | `sonnet` | `haiku`). */
  tier: ModelTier
  /** Anthropic provider COGS in USD micros (USD * 1e6) — pre-buffer. */
  providerUsdMicros: number
  /** After applying `bufferBps` margin. */
  bufferedUsdMicros: number
  /** Snapshot of the pricing config that produced this result. */
  config: {
    bufferBps: number
    retailUsdPerCreditMicros: number
    minChargeCredits: number
  }
}

const USD_TO_MICROS = 1_000_000
const CENTS_TO_MICROS = 10_000 // 1 cent = 10_000 micros

function readIntEnv(name: string, fallback: number, min = 0): number {
  const raw = process.env[name]?.trim()
  if (!raw) return fallback
  const n = Number.parseInt(raw, 10)
  if (!Number.isFinite(n) || n < min) return fallback
  return n
}

/**
 * Active pricing config. Read each call — picks up env changes without a
 * restart in dev. Tiny overhead vs. the network round-trip below.
 */
function readPricingConfig() {
  return {
    /** +15% margin by default; cushions Anthropic price moves and cache misses. */
    bufferBps: readIntEnv("CREDITS_BUFFER_BPS", 1500, 0),
    /** $0.05/credit default = 50_000 micros. */
    retailUsdPerCreditMicros: readIntEnv(
      "RETAIL_USD_PER_CREDIT_MICROS",
      50_000,
      1,
    ),
    minChargeCredits: readIntEnv("CREDITS_MIN_CHARGE", 1, 0),
  }
}

/**
 * Provider-cost (Anthropic) for a usage event in USD micros.
 *
 * NOTE: cache_write and cache_read tokens are priced by Anthropic at multipliers
 * of the input rate (typically 1.25x for write, 0.10x for read). The current
 * `PRICING` table in `model-routing.ts` doesn't break out cache rates yet, so
 * we bill cache tokens at the regular input rate. This is conservative
 * (over-charges slightly on cache reads) and is corrected when the cache rates
 * are added to the pricing table — set `bufferBps` higher in the meantime.
 */
function providerUsdMicrosFor(usage: UsageEvent): {
  micros: number
  tier: ModelTier
} {
  const tier = tierFromModelId(usage.modelId)
  // We approximate cache writes/reads as input tokens for now (see note above).
  const inputEquivalent =
    usage.inputTokens +
    (usage.cacheWriteTokens ?? 0) +
    (usage.cacheReadTokens ?? 0)
  const cents = estimateCostCents(tier, inputEquivalent, usage.outputTokens)
  return { micros: cents * CENTS_TO_MICROS, tier }
}

/**
 * Convert a usage event into a charged-credits amount.
 *
 * Math (all integer):
 *   provider_usd_micros = sum_over_buckets(tokens * rate_micros / 1_000_000)
 *   buffered_usd_micros = provider_usd_micros * (10_000 + bufferBps) / 10_000
 *   credits = max(minChargeCredits,
 *                 ceil(buffered_usd_micros / retailUsdPerCreditMicros))
 *
 * Returns `credits = 0` only when `inputTokens + outputTokens === 0` (e.g.
 * provider 5xx before any tokens were billed). Callers should skip writing a
 * ledger row when `credits === 0`.
 */
export function priceUsage(usage: UsageEvent): PricedSpend {
  const config = readPricingConfig()
  const totalTokens =
    usage.inputTokens +
    usage.outputTokens +
    (usage.cacheWriteTokens ?? 0) +
    (usage.cacheReadTokens ?? 0)

  if (totalTokens <= 0) {
    const tier = tierFromModelId(usage.modelId)
    return {
      credits: 0,
      tier,
      providerUsdMicros: 0,
      bufferedUsdMicros: 0,
      config,
    }
  }

  const { micros: providerUsdMicros, tier } = providerUsdMicrosFor(usage)
  const bufferedUsdMicros = Math.floor(
    (providerUsdMicros * (10_000 + config.bufferBps)) / 10_000,
  )
  const rawCredits = Math.ceil(bufferedUsdMicros / config.retailUsdPerCreditMicros)
  const credits = Math.max(config.minChargeCredits, rawCredits)

  return { credits, tier, providerUsdMicros, bufferedUsdMicros, config }
}

/**
 * Reservation-sizing helper. Charges the *worst case*: caller-supplied
 * `maxOutputTokens` (typically the model's `max_tokens` cap) and the actual
 * input tokens from `messages.countTokens()` (Anthropic's BPE).
 *
 * The reservation can never be smaller than `MIN_RESERVATION_CREDITS`
 * (default 4) so a sub-100-token answer doesn't slip through with `credits=0`.
 */
export function priceReservation(input: {
  modelId: string
  inputTokens: number
  maxOutputTokens: number
}): PricedSpend {
  const minReservation = readIntEnv("CREDITS_MIN_RESERVATION", 4, 1)
  const priced = priceUsage({
    modelId: input.modelId,
    inputTokens: input.inputTokens,
    outputTokens: input.maxOutputTokens,
  })
  if (priced.credits < minReservation) {
    return { ...priced, credits: minReservation }
  }
  return priced
}

/**
 * Convenience: USD value of N credits (for invoice / receipt copy).
 * Returns USD cents (integer).
 */
export function creditsToUsdCents(credits: number): number {
  const { retailUsdPerCreditMicros } = readPricingConfig()
  return Math.round((credits * retailUsdPerCreditMicros) / CENTS_TO_MICROS)
}

/** Convenience: USD value of N credits in dollars (float, for display only). */
export function creditsToUsd(credits: number): number {
  const { retailUsdPerCreditMicros } = readPricingConfig()
  return (credits * retailUsdPerCreditMicros) / USD_TO_MICROS
}
