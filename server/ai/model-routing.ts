/**
 * Model router per spec §03.
 *
 * Priority: admin DB config > env var fallback > hardcoded default.
 * Admin panel (super-admin → System → AI Models) writes to `platform_settings`
 * table; settings are cached in-memory for 60 s.  Env vars (`ANTHROPIC_MODEL_*`)
 * serve as fallbacks when the admin has not yet configured a mode.
 */

import {
  getAiModelSettings,
  tierFromModelId,
  DEFAULT_AI_MODELS,
  type AiModelConfig,
} from "@/server/admin/ai-model-settings"

export type ModelTier = "opus" | "sonnet" | "haiku"

/** Minimal shape used by `selectModel` — avoids coupling to a heavy history type. */
export interface HistoryMessage {
  role: "user" | "assistant" | string
  content: string
  sentAt?: Date | string | null
}

export interface ModelIds {
  opus: string
  sonnet: string
  haiku: string
}

const DEFAULT_MODELS: ModelIds = {
  opus: "claude-opus-4-7",
  sonnet: "claude-sonnet-4-6",
  haiku: "claude-haiku-4-5-20251001",
}

export function getModelIds(): ModelIds {
  return {
    opus: process.env.ANTHROPIC_MODEL_OPUS?.trim() || DEFAULT_MODELS.opus,
    sonnet: process.env.ANTHROPIC_MODEL_SONNET?.trim() || DEFAULT_MODELS.sonnet,
    haiku: process.env.ANTHROPIC_MODEL_HAIKU?.trim() || DEFAULT_MODELS.haiku,
  }
}

const COMPLEX_SIGNALS = [
  /architect/i,
  /refactor\s+entire/i,
  /redesign/i,
  /from\s+scratch/i,
  /landing\s+page/i,
  /entire\s+app/i,
  /multi[-\s]?step/i,
]

const SIMPLE_EDIT_SIGNALS = [
  /^\s*(change|update|fix|rename|set)\s+.{0,60}$/i,
  /typo/i,
  /color/i,
  /padding/i,
  /font\s+size/i,
]

/** Heuristic used for both tier selection and model lookup. */
export function selectTier(message: string, history: HistoryMessage[] = []): ModelTier {
  const msg = (message ?? "").trim()
  const isFirstUserTurn =
    history.filter((h) => h.role === "user").length === 0 && msg.length > 0

  if (isFirstUserTurn) return "opus"
  if (COMPLEX_SIGNALS.some((rx) => rx.test(msg))) return "opus"

  const oneLiner = !msg.includes("\n") && msg.length <= 120
  if (oneLiner && SIMPLE_EDIT_SIGNALS.some((rx) => rx.test(msg))) return "haiku"

  return "sonnet"
}

export interface SelectedModel {
  tier: ModelTier
  id: string
}

export function selectModel(
  message: string,
  history: HistoryMessage[] = [],
): SelectedModel {
  const tier = selectTier(message, history)
  const ids = getModelIds()
  return { tier, id: ids[tier] }
}

export type BuilderModeTier = "asking" | "planning" | "building" | "healing"

export async function selectModelForMode(
  mode: BuilderModeTier,
  message: string,
  history: HistoryMessage[] = [],
): Promise<SelectedModel> {
  let dbConfig: AiModelConfig | null = null
  try {
    dbConfig = await getAiModelSettings()
  } catch {
    // fall through to env/defaults
  }

  const envIds = getModelIds()

  const resolve = (
    dbValue: string | undefined,
    envFallback: string,
  ): string => dbValue?.trim() || envFallback

  switch (mode) {
    case "asking": {
      const id = resolve(dbConfig?.askingModel, envIds.sonnet)
      return { tier: tierFromModelId(id), id }
    }
    case "planning": {
      const id = resolve(dbConfig?.planningModel, envIds.opus)
      return { tier: tierFromModelId(id), id }
    }
    case "healing": {
      const id = resolve(dbConfig?.healingModel, envIds.haiku)
      return { tier: tierFromModelId(id), id }
    }
    case "building":
    default: {
      const id = resolve(dbConfig?.buildingModel, envIds.opus)
      return { tier: tierFromModelId(id), id }
    }
  }
}

/**
 * Per-million-tokens pricing for billing/observability.  Numbers are rough
 * list prices as of late 2025; update alongside the model id changes above.
 * Values are USD cents per million tokens for both input and output so we can
 * compute `totalCostCents` in `ai_generation_runs`.
 */
const PRICING: Record<ModelTier, { inputCentsPerMTok: number; outputCentsPerMTok: number }> = {
  opus: { inputCentsPerMTok: 1500, outputCentsPerMTok: 7500 },
  sonnet: { inputCentsPerMTok: 300, outputCentsPerMTok: 1500 },
  haiku: { inputCentsPerMTok: 80, outputCentsPerMTok: 400 },
}

export function estimateCostCents(
  tier: ModelTier,
  inputTokens: number,
  outputTokens: number,
): number {
  const p = PRICING[tier]
  const cents =
    (p.inputCentsPerMTok * inputTokens + p.outputCentsPerMTok * outputTokens) /
    1_000_000
  return Math.round(cents)
}
