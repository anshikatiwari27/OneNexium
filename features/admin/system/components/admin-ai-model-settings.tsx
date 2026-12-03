"use client"

import { useEffect, useState, useCallback } from "react"

import {
  adminButtonPrimaryClass,
  adminFormLabelClass,
  adminSelectClass,
} from "@/features/admin/ui"
import { cn } from "@/shared/lib/utils"

type ModelOption = { id: string; label: string; tier: string }
type AiModelConfig = {
  askingModel: string
  planningModel: string
  buildingModel: string
  healingModel: string
}

const MODE_INFO: {
  key: keyof AiModelConfig
  label: string
  description: string
}[] = [
  {
    key: "askingModel",
    label: "Ask Mode",
    description: "Gathers requirements — asks clarifying questions about what the user wants to build.",
  },
  {
    key: "planningModel",
    label: "Planning Mode",
    description: "Creates the build plan with pages, features, and styling after requirements are confirmed.",
  },
  {
    key: "buildingModel",
    label: "Building Mode",
    description: "Writes the actual code — generates files via tool calls in a multi-round agent loop.",
  },
  {
    key: "healingModel",
    label: "Healing Mode",
    description: "Fixes build errors automatically — iterates on compile errors after a failed build.",
  },
]

export function AdminAiModelSettings() {
  const [config, setConfig] = useState<AiModelConfig | null>(null)
  const [options, setOptions] = useState<ModelOption[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string } | null>(null)

  useEffect(() => {
    fetch("/api/admin/ai-models")
      .then((r) => r.json())
      .then((data) => {
        setConfig(data.config)
        setOptions(data.options)
      })
      .catch(() => setFeedback({ ok: false, message: "Failed to load settings" }))
      .finally(() => setLoading(false))
  }, [])

  const handleChange = useCallback(
    (key: keyof AiModelConfig, value: string) => {
      setConfig((prev) => (prev ? { ...prev, [key]: value } : prev))
      setFeedback(null)
    },
    [],
  )

  const handleSave = useCallback(async () => {
    if (!config) return
    setSaving(true)
    setFeedback(null)
    try {
      const res = await fetch("/api/admin/ai-models", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(config),
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.error ?? `HTTP ${res.status}`)
      }
      const data = await res.json()
      setConfig(data.config)
      setFeedback({ ok: true, message: "Settings saved" })
    } catch (err) {
      setFeedback({ ok: false, message: err instanceof Error ? err.message : "Save failed" })
    } finally {
      setSaving(false)
    }
  }, [config])

  if (loading) {
    return (
      <div className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
        <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-muted-foreground border-t-transparent" />
        Loading AI model settings…
      </div>
    )
  }

  if (!config) {
    return (
      <p className="py-4 text-sm text-destructive">
        Failed to load AI model settings.
      </p>
    )
  }

  return (
    <div className="space-y-5">
      <div className="grid gap-5 sm:grid-cols-2">
        {MODE_INFO.map(({ key, label, description }) => (
          <div key={key}>
            <label htmlFor={`ai-model-${key}`} className={adminFormLabelClass}>
              {label}
            </label>
            <select
              id={`ai-model-${key}`}
              value={config[key]}
              onChange={(e) => handleChange(key, e.target.value)}
              className={adminSelectClass}
            >
              {options.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
            <p className="mt-1.5 text-[11px] leading-snug text-muted-foreground">
              {description}
            </p>
          </div>
        ))}
      </div>

      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className={cn(adminButtonPrimaryClass, "disabled:opacity-50")}
        >
          {saving ? "Saving…" : "Save Changes"}
        </button>
        {feedback && (
          <span
            className={cn(
              "text-sm font-medium",
              feedback.ok ? "text-emerald-600 dark:text-emerald-400" : "text-destructive",
            )}
          >
            {feedback.message}
          </span>
        )}
      </div>
    </div>
  )
}
