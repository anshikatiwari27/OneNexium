"use client"

import {
  FileCode2,
  FolderTree,
  Hammer,
  Loader2,
  Check,
  X,
  Wand2,
  Rocket,
  KeyRound,
} from "lucide-react"
import { motion } from "motion/react"

import { getToolLabel, type ToolLabel } from "../lib/tool-labels"
import type { StreamingToolCall } from "../lib/use-ai-stream"

const ICON_MAP: Record<ToolLabel["icon"], React.ComponentType<{ className?: string }>> = {
  file: FileCode2,
  folder: FolderTree,
  hammer: Hammer,
  wand: Wand2,
  rocket: Rocket,
  secret: KeyRound,
}

function formatDuration(ms?: number): string | null {
  if (ms == null) return null
  if (ms < 1000) return `${ms}ms`
  return `${(ms / 1000).toFixed(ms >= 10_000 ? 0 : 1)}s`
}

export function ToolStatusChip({ call }: { call: StreamingToolCall }) {
  const label = getToolLabel(call.tool)
  const Icon = ICON_MAP[label.icon] ?? Wand2
  const duration = formatDuration(call.durationMs)

  const isRunning = call.status === "running"
  const isError = call.status === "error"
  const isDone = call.status === "complete"

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 4, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
      className={`inline-flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium shadow-sm transition-colors duration-300 ${
        isError
          ? "border-red-400/40 bg-red-50/80 text-red-900 dark:border-red-500/40 dark:bg-red-950/40 dark:text-red-100"
          : isDone
            ? "border-emerald-400/40 bg-emerald-50/70 text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-950/30 dark:text-emerald-100"
            : "border-[var(--nx-nav-active-border)]/50 bg-[var(--nx-nav-pill-bg)]/80 text-foreground"
      }`}
      title={
        isError
          ? `${label.title} failed: ${call.error ?? "unknown error"}`
          : label.title
      }
    >
      <span className="relative inline-flex h-4 w-4 items-center justify-center">
        {isRunning ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : isError ? (
          <X className="h-3.5 w-3.5" />
        ) : isDone ? (
          <Check className="h-3.5 w-3.5" />
        ) : (
          <Icon className="h-3.5 w-3.5" />
        )}
      </span>
      <span className="truncate">
        {isRunning ? label.running : isError ? `${label.title} failed` : label.done}
      </span>
      {duration ? (
        <span className="ml-1 text-[10px] tabular-nums text-muted-foreground">
          {duration}
        </span>
      ) : null}
    </motion.div>
  )
}

export function ToolStatusChipList({ calls }: { calls: StreamingToolCall[] }) {
  if (!calls.length) return null
  return (
    <div className="flex flex-wrap gap-1.5">
      {calls.map((call) => (
        <ToolStatusChip key={call.id} call={call} />
      ))}
    </div>
  )
}
