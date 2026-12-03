import { eq } from "drizzle-orm"

import { getDb } from "@/server/db/client"
import { platformSettings } from "@/server/db/schema"

export type AiModelConfig = {
  askingModel: string
  planningModel: string
  buildingModel: string
  healingModel: string
}

export const AI_MODEL_OPTIONS = [
  { id: "claude-opus-4-7", label: "Claude Opus 4.7 (Latest)", tier: "opus" as const },
  { id: "claude-opus-4-1-20250805", label: "Claude Opus 4.1", tier: "opus" as const },
  { id: "claude-sonnet-4-6", label: "Claude Sonnet 4.6 (Latest)", tier: "sonnet" as const },
  { id: "claude-sonnet-4-5-20250929", label: "Claude Sonnet 4.5", tier: "sonnet" as const },
  { id: "claude-haiku-4-5-20251001", label: "Claude Haiku 4.5", tier: "haiku" as const },
] as const

const VALID_MODEL_IDS: Set<string> = new Set(AI_MODEL_OPTIONS.map((m) => m.id))

export const DEFAULT_AI_MODELS: AiModelConfig = {
  askingModel: "claude-sonnet-4-6",
  planningModel: "claude-opus-4-7",
  buildingModel: "claude-opus-4-7",
  healingModel: "claude-haiku-4-5-20251001",
}

const SETTINGS_KEY = "ai_models"
const CACHE_TTL_MS = 60_000

let cachedConfig: AiModelConfig | null = null
let cachedAt = 0

export function tierFromModelId(modelId: string): "opus" | "sonnet" | "haiku" {
  if (modelId.includes("opus")) return "opus"
  if (modelId.includes("sonnet")) return "sonnet"
  return "haiku"
}

export async function getAiModelSettings(): Promise<AiModelConfig> {
  if (cachedConfig && Date.now() - cachedAt < CACHE_TTL_MS) {
    return cachedConfig
  }

  try {
    const db = getDb()
    const rows = await db
      .select({ value: platformSettings.value })
      .from(platformSettings)
      .where(eq(platformSettings.key, SETTINGS_KEY))
      .limit(1)

    const raw = rows[0]?.value as Partial<AiModelConfig> | null
    if (raw && typeof raw === "object") {
      cachedConfig = {
        askingModel: (typeof raw.askingModel === "string" && VALID_MODEL_IDS.has(raw.askingModel)) ? raw.askingModel : DEFAULT_AI_MODELS.askingModel,
        planningModel: (typeof raw.planningModel === "string" && VALID_MODEL_IDS.has(raw.planningModel)) ? raw.planningModel : DEFAULT_AI_MODELS.planningModel,
        buildingModel: (typeof raw.buildingModel === "string" && VALID_MODEL_IDS.has(raw.buildingModel)) ? raw.buildingModel : DEFAULT_AI_MODELS.buildingModel,
        healingModel: (typeof raw.healingModel === "string" && VALID_MODEL_IDS.has(raw.healingModel)) ? raw.healingModel : DEFAULT_AI_MODELS.healingModel,
      }
    } else {
      cachedConfig = { ...DEFAULT_AI_MODELS }
    }
  } catch (err) {
    console.warn("[ai-model-settings] failed to read config, using defaults:", err)
    cachedConfig = { ...DEFAULT_AI_MODELS }
  }

  cachedAt = Date.now()
  return cachedConfig
}

export async function updateAiModelSettings(
  config: AiModelConfig,
  updatedBy: string,
): Promise<AiModelConfig> {
  const validated: AiModelConfig = {
    askingModel: VALID_MODEL_IDS.has(config.askingModel) ? config.askingModel : DEFAULT_AI_MODELS.askingModel,
    planningModel: VALID_MODEL_IDS.has(config.planningModel) ? config.planningModel : DEFAULT_AI_MODELS.planningModel,
    buildingModel: VALID_MODEL_IDS.has(config.buildingModel) ? config.buildingModel : DEFAULT_AI_MODELS.buildingModel,
    healingModel: VALID_MODEL_IDS.has(config.healingModel) ? config.healingModel : DEFAULT_AI_MODELS.healingModel,
  }

  const db = getDb()
  await db
    .insert(platformSettings)
    .values({
      key: SETTINGS_KEY,
      value: validated,
      updatedAt: new Date(),
      updatedBy,
    })
    .onConflictDoUpdate({
      target: platformSettings.key,
      set: {
        value: validated,
        updatedAt: new Date(),
        updatedBy,
      },
    })

  cachedConfig = validated
  cachedAt = Date.now()
  return validated
}
