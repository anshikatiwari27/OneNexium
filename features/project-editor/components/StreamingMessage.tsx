"use client"

import { motion, AnimatePresence } from "motion/react"
import {
  AlertTriangle,
  Bot,
  CreditCard,
  Loader2,
  Lock,
  ServerCrash,
  Timer,
  WifiOff,
} from "lucide-react"
import type { LucideIcon } from "lucide-react"

import { BRAND_GRADIENT } from "@/shared/lib/brand"

import { LiveUrlCard } from "./LiveUrlCard"
import { ToolStatusChipList } from "./ToolStatusChip"
import type { AiErrorCode, AiStreamState } from "../lib/use-ai-stream"

interface ErrorStyle {
  Icon: LucideIcon
  tone:
    | "critical"
    | "warning"
    | "info"
}

function styleForCode(code: AiErrorCode | undefined): ErrorStyle {
  switch (code) {
    // Onenexium wallet empty (user-fixable) → same warning chrome as the
    // upstream Anthropic-quota case below; the message itself differs.
    case "credit_exhausted":
    case "anthropic_credit_exhausted":
      return { Icon: CreditCard, tone: "warning" }
    case "anthropic_rate_limit":
    case "rate_limit":
      return { Icon: Timer, tone: "info" }
    case "anthropic_auth":
    case "unauthorized":
    case "forbidden":
    case "mcp_unauthorized":
    case "mcp_forbidden":
      return { Icon: Lock, tone: "warning" }
    case "network":
    case "mcp_unreachable":
    case "anthropic_timeout":
    case "timeout":
      return { Icon: WifiOff, tone: "info" }
    case "anthropic_overloaded":
    case "anthropic_unavailable":
    case "mcp_server_error":
    case "server_error":
      return { Icon: ServerCrash, tone: "info" }
    default:
      return { Icon: AlertTriangle, tone: "critical" }
  }
}

const TONE_CLASSES: Record<ErrorStyle["tone"], string> = {
  critical:
    "border-red-400/40 bg-red-50/80 text-red-900 dark:border-red-500/40 dark:bg-red-950/40 dark:text-red-100",
  warning:
    "border-amber-400/50 bg-amber-50/80 text-amber-900 dark:border-amber-500/40 dark:bg-amber-950/30 dark:text-amber-100",
  info: "border-sky-400/40 bg-sky-50/80 text-sky-900 dark:border-sky-500/40 dark:bg-sky-950/30 dark:text-sky-100",
}

/**
 * Ephemeral bubble for the AI's in-progress response. Rendered only while the
 * stream is active (or has produced text but not yet been persisted).
 */
export function StreamingMessage({ state }: { state: AiStreamState }) {
  const hasContent =
    state.streaming ||
    state.text.length > 0 ||
    state.toolCalls.length > 0 ||
    !!state.statusMessage ||
    !!state.healing ||
    !!state.liveUrl ||
    !!state.error

  if (!hasContent) return null

  return (
    <motion.div
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex gap-3"
    >
      <div
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-white shadow-sm ring-1 ring-white/20"
        style={{ background: BRAND_GRADIENT }}
      >
        <Bot className="h-4 w-4" />
      </div>

      <div className="flex min-w-0 max-w-[min(90%,22rem)] flex-col gap-2 sm:max-w-[90%]">
        <AnimatePresence>
          {state.statusMessage ? (
            <motion.div
              key="status"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.25 }}
              className="inline-flex items-center gap-1.5 self-start rounded-lg border border-border/50 bg-card/80 px-2.5 py-1 text-[11px] text-muted-foreground"
            >
              <Loader2 className="h-3 w-3 animate-spin" />
              <span>{state.statusMessage}</span>
            </motion.div>
          ) : null}
        </AnimatePresence>

        <AnimatePresence>
          {state.healing ? (
            <motion.div
              key="healing"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.25 }}
              className="inline-flex items-center gap-1.5 self-start rounded-lg border border-amber-400/40 bg-amber-50/80 px-2.5 py-1 text-[11px] text-amber-900 dark:border-amber-500/40 dark:bg-amber-950/30 dark:text-amber-100"
            >
              <Loader2 className="h-3 w-3 animate-spin" />
              <span>
                Healing build — attempt {state.healing.attempt}/{state.healing.total} ·{" "}
                {state.healing.errorCount} error{state.healing.errorCount === 1 ? "" : "s"}
              </span>
            </motion.div>
          ) : null}
        </AnimatePresence>

        <ToolStatusChipList calls={state.toolCalls} />

        {state.text ? (
          <div className="rounded-2xl rounded-tl-md border border-border/60 bg-card/95 px-4 py-3 text-[13px] leading-relaxed text-foreground/95 shadow-sm ring-1 ring-border/25">
            <p className="whitespace-pre-wrap break-words">
              {state.text}
              {state.streaming ? (
                <span className="ml-0.5 inline-block h-3 w-[1.5px] translate-y-[2px] animate-pulse rounded-sm bg-foreground/60" />
              ) : null}
            </p>
          </div>
        ) : state.streaming && !state.toolCalls.length && !state.statusMessage ? (
          <div className="inline-flex items-center gap-1.5 self-start rounded-lg border border-border/50 bg-card/80 px-2.5 py-1 text-[11px] text-muted-foreground">
            <Loader2 className="h-3 w-3 animate-spin" />
            <span>Thinking…</span>
          </div>
        ) : null}

        {state.liveUrl ? <LiveUrlCard url={state.liveUrl} /> : null}

        {state.error ? <ErrorBanner error={state.error} /> : null}
      </div>
    </motion.div>
  )
}

function ErrorBanner({
  error,
}: {
  error: NonNullable<AiStreamState["error"]>
}) {
  const { Icon, tone } = styleForCode(error.code)
  return (
    <motion.div
      initial={{ opacity: 0, x: -6 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
      role="alert"
      className={`flex gap-2 rounded-xl border px-3 py-2 text-[12px] ${TONE_CLASSES[tone]}`}
    >
      <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="break-words font-medium">{error.message}</span>
        {error.hint ? (
          <span className="break-words text-[11px] opacity-80">
            {error.hint}
          </span>
        ) : null}
      </div>
    </motion.div>
  )
}
