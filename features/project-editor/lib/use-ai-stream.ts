"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { createParser, type EventSourceMessage } from "eventsource-parser"
import type { BuilderPlan } from "@/features/workspace/types"

/**
 * Stable error tag.  Mirrors `server/ai/errors.ts#AiErrorCode` — keep in sync.
 *
 * `credit_exhausted` is the Onenexium-side billing failure (user wallet
 * empty / mid-stream budget hit zero); `anthropic_credit_exhausted` is the
 * upstream Anthropic-account quota — they're styled differently because
 * the user can fix the first (top up) but not the second (admin must).
 */
export type AiErrorCode =
  | "anthropic_credit_exhausted"
  | "anthropic_rate_limit"
  | "anthropic_overloaded"
  | "anthropic_auth"
  | "anthropic_bad_request"
  | "anthropic_unavailable"
  | "anthropic_timeout"
  | "mcp_unreachable"
  | "mcp_unauthorized"
  | "mcp_forbidden"
  | "mcp_not_found"
  | "mcp_server_error"
  | "build_failed"
  | "timeout"
  | "network"
  | "aborted"
  | "unauthorized"
  | "forbidden"
  | "not_found"
  | "rate_limit"
  | "bad_request"
  | "server_error"
  | "credit_exhausted"
  | "unknown"

/**
 * Shape of every event emitted by `POST /api/ai/chat`.  Must stay in sync with
 * `server/ai/sse.ts#AiSseEvent`.
 */
export type AiStreamEvent =
  | { type: "text"; content: string }
  | { type: "tool_start"; id: string; tool: string; input?: unknown }
  | { type: "tool_input"; id: string; delta: string }
  | {
      type: "tool_complete"
      id: string
      durationMs: number
      ok: boolean
      result?: unknown
    }
  | { type: "tool_error"; id: string; error: string; code?: AiErrorCode }
  | { type: "healing"; attempt: number; total: number; errorCount: number }
  | { type: "live_url"; url: string }
  | { type: "preview_url"; url: string }
  | { type: "status"; message: string }
  | { type: "mode_change"; mode: string; message?: string }
  | { type: "ai_question"; questionIndex: number; totalQuestions: number; question: string; options: string[] }
  | { type: "plan_ready"; plan: BuilderPlan }
  | { type: "ping" }
  | { type: "error"; message: string; code?: AiErrorCode; hint?: string }
  | { type: "done"; runId: string }

export interface StreamingToolCall {
  id: string
  tool: string
  status: "running" | "complete" | "error"
  durationMs?: number
  error?: string
  errorCode?: AiErrorCode
}

export interface AiStreamError {
  /** User-facing sentence — safe to render directly. */
  message: string
  /** Optional follow-up ("what to do next"). */
  hint?: string
  /** Stable tag for styling / icons. */
  code: AiErrorCode
}

export interface AiStreamState {
  /** True while the POST → SSE stream is open. */
  streaming: boolean
  /** Accumulated assistant text delta. */
  text: string
  /** Tool calls keyed by id, in the order they were announced. */
  toolCalls: StreamingToolCall[]
  /** Latest `status` event message (used for "Building…" banner). */
  statusMessage: string | null
  /** Most recent `healing` event (if any). */
  healing: { attempt: number; total: number; errorCount: number } | null
  /** Final deployed URL delivered by the `live_url` event. */
  liveUrl: string | null
  /** Preview URL delivered by the `preview_url` event. */
  previewUrl: string | null
  /** Terminal error (user-visible). */
  error: AiStreamError | null
  /** Current builder mode (three-mode pipeline). */
  builderMode: string | null
  /** Questions emitted during Ask Mode. */
  aiQuestions: Array<{ question: string; index: number; total: number; options: string[] }>
  /** Structured build plan from Planning Mode. */
  builderPlan: BuilderPlan | null
}

/** Stream fields used by preview / tool UI — excludes high-frequency `text` updates. */
export type AiStreamMetaState = Omit<AiStreamState, "text">

const EMPTY_STATE: AiStreamState = {
  streaming: false,
  text: "",
  toolCalls: [],
  statusMessage: null,
  healing: null,
  liveUrl: null,
  previewUrl: null,
  error: null,
  builderMode: null,
  aiQuestions: [],
  builderPlan: null,
}

/**
 * Map pre-flight HTTP status codes from `/api/ai/chat` (before the SSE body
 * starts) to friendly copy.  The route returns JSON with `{ error: "..." }`
 * for these cases (auth, rate-limit, not-found, etc.).
 */
async function readHttpError(
  response: Response,
): Promise<AiStreamError> {
  let serverMessage = ""
  try {
    /*
     * Two body shapes are accepted to keep the hook resilient as routes
     * evolve:
     *   { error: "..." }                       — legacy free-form
     *   { error: { code, message }, message? } — Credit Engine routes (402)
     *   { message: "..." }                     — generic
     */
    const json = (await response.json()) as {
      error?: string | { code?: string; message?: string }
      message?: string
    }
    if (typeof json?.error === "string") {
      serverMessage = json.error
    } else if (json?.error && typeof json.error === "object") {
      serverMessage = json.error.message ?? ""
    }
    if (!serverMessage && typeof json?.message === "string") {
      serverMessage = json.message
    }
    serverMessage = serverMessage.toString().trim()
  } catch {
    try {
      serverMessage = (await response.text()).trim().slice(0, 300)
    } catch {
      serverMessage = ""
    }
  }

  switch (response.status) {
    case 401:
      return {
        code: "unauthorized",
        message: "Please sign in to continue.",
        hint: "Your session has expired.",
      }
    case 403:
      return {
        code: "forbidden",
        message: "You don't have access to this project.",
      }
    case 404:
      return {
        code: "not_found",
        message: serverMessage || "This project couldn't be found.",
      }
    case 429:
      return {
        code: "rate_limit",
        message: "You're sending messages too quickly.",
        hint: "Please wait a few seconds and try again.",
      }
    case 400:
      return {
        code: "bad_request",
        message: serverMessage || "That request wasn't valid.",
        hint: "Please try again with a different message.",
      }
    case 402:
      return {
        code: "credit_exhausted",
        message:
          serverMessage ||
          "You're out of credits — top up to keep using the AI builder.",
        hint: "Open the Credits dialog in the navbar or visit Billing to add a pack.",
      }
    case 503:
      return {
        code: "server_error",
        message: "The AI builder isn't configured yet.",
        hint: "An admin needs to set the API keys before messages can be sent.",
      }
    default:
      return {
        code: "server_error",
        message: "The server returned an unexpected error.",
        hint: "Please try again in a moment.",
      }
  }
}

function classifyClientError(err: unknown): AiStreamError {
  const msg = err instanceof Error ? err.message : String(err)
  if (/fetch|network|failed to fetch|load failed|ECONNRESET/i.test(msg)) {
    return {
      code: "network",
      message: "Connection to the AI service was interrupted.",
      hint: "This sometimes happens during long builds behind a load balancer. Try sending your request again, or wait for the current build in AWS to finish and retry.",
    }
  }
  if (/timeout|timed out/i.test(msg)) {
    return {
      code: "timeout",
      message: "The request timed out.",
      hint: "Please try again.",
    }
  }
  return {
    code: "unknown",
    message: "Something went wrong while sending your message.",
    hint: "Please try again in a moment.",
  }
}

export interface SendChatInput {
  projectId: string
  message: string
  mode?: "ask" | "plan" | "build" | "confirm_requirements" | "approve_plan"
}

export interface SendChatOptions {
  /** Called only after the SSE body is read to completion (not on HTTP preflight errors, network throw, or user abort). */
  onDone?: () => void | Promise<void>
}

/**
 * Stateful React hook that manages a single `/api/ai/chat` SSE stream.
 *
 * - **Text tokens** are accumulated in a ref and flushed at most once per
 *   animation frame so React does not re-render on every model delta.
 * - **Non-text events** flush pending text first so ordering matches the server.
 *
 * Starting a new `send(...)` cancels the previous in-flight stream via
 * `AbortController`.  Unmounting also cancels so we don't leak fetches when
 * the user navigates away.
 */
export function useAiStream() {
  const [state, setState] = useState<AiStreamState>(EMPTY_STATE)
  const abortRef = useRef<AbortController | null>(null)
  const textPendingRef = useRef("")
  const textRafRef = useRef<number | null>(null)

  const cancelTextRaf = useCallback(() => {
    if (textRafRef.current !== null) {
      cancelAnimationFrame(textRafRef.current)
      textRafRef.current = null
    }
  }, [])

  const flushTextPendingSync = useCallback(() => {
    cancelTextRaf()
    const chunk = textPendingRef.current
    textPendingRef.current = ""
    if (!chunk) return
    setState((prev) => ({ ...prev, text: prev.text + chunk }))
  }, [cancelTextRaf])

  const scheduleTextFlush = useCallback(() => {
    if (textRafRef.current !== null) return
    textRafRef.current = requestAnimationFrame(() => {
      textRafRef.current = null
      const chunk = textPendingRef.current
      textPendingRef.current = ""
      if (!chunk) return
      setState((prev) => ({ ...prev, text: prev.text + chunk }))
    })
  }, [])

  useEffect(() => {
    return () => {
      cancelTextRaf()
      textPendingRef.current = ""
      abortRef.current?.abort()
    }
  }, [cancelTextRaf])

  const reset = useCallback(() => {
    cancelTextRaf()
    textPendingRef.current = ""
    abortRef.current?.abort()
    abortRef.current = null
    setState(EMPTY_STATE)
  }, [cancelTextRaf])

  const applyEvent = useCallback(
    (event: AiStreamEvent) => {
      if (event.type === "text") {
        textPendingRef.current += event.content
        scheduleTextFlush()
        return
      }
      if (event.type === "ping" || event.type === "tool_input") {
        return
      }

      flushTextPendingSync()

      setState((prev) => {
        switch (event.type) {
          case "tool_start": {
            if (prev.toolCalls.some((tc) => tc.id === event.id)) return prev
            return {
              ...prev,
              toolCalls: [
                ...prev.toolCalls,
                { id: event.id, tool: event.tool, status: "running" },
              ],
            }
          }
          case "tool_complete":
            return {
              ...prev,
              toolCalls: prev.toolCalls.map((tc) =>
                tc.id === event.id
                  ? {
                      ...tc,
                      status: event.ok ? "complete" : "error",
                      durationMs: event.durationMs,
                    }
                  : tc,
              ),
            }
          case "tool_error":
            return {
              ...prev,
              toolCalls: prev.toolCalls.map((tc) =>
                tc.id === event.id
                  ? {
                      ...tc,
                      status: "error",
                      error: event.error,
                      ...(event.code ? { errorCode: event.code } : {}),
                    }
                  : tc,
              ),
            }
          case "healing":
            return {
              ...prev,
              healing: {
                attempt: event.attempt,
                total: event.total,
                errorCount: event.errorCount,
              },
            }
          case "status":
            return { ...prev, statusMessage: event.message }
          case "live_url":
            return { ...prev, liveUrl: event.url }
          case "preview_url":
            return { ...prev, previewUrl: event.url }
          case "error":
            return {
              ...prev,
              error: {
                message: event.message,
                code: event.code ?? "unknown",
                ...(event.hint ? { hint: event.hint } : {}),
              },
            }
          case "mode_change":
            return { ...prev, builderMode: event.mode }
          case "ai_question":
            return {
              ...prev,
              aiQuestions: [
                ...prev.aiQuestions,
                { question: event.question, index: event.questionIndex, total: event.totalQuestions, options: event.options },
              ],
            }
          case "plan_ready":
            return { ...prev, builderPlan: event.plan }
          case "done":
            return { ...prev, streaming: false }
          default:
            return prev
        }
      })
    },
    [flushTextPendingSync, scheduleTextFlush],
  )

  const send = useCallback(
    async ({ projectId, message, mode }: SendChatInput, opts?: SendChatOptions) => {
      abortRef.current?.abort()
      const controller = new AbortController()
      abortRef.current = controller

      cancelTextRaf()
      textPendingRef.current = ""
      setState({ ...EMPTY_STATE, streaming: true })

      let sseBodyFullyRead = false

      try {
        const response = await fetch("/api/ai/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
          body: JSON.stringify({ projectId, message, ...(mode ? { mode } : {}) }),
          signal: controller.signal,
        })

        if (!response.ok) {
          const { message: userMessage, hint, code } =
            await readHttpError(response)
          setState((prev) => ({
            ...prev,
            streaming: false,
            error: { message: userMessage, code, ...(hint ? { hint } : {}) },
          }))
          return
        }

        if (!response.body) {
          setState((prev) => ({
            ...prev,
            streaming: false,
            error: {
              message: "The server didn't return a response.",
              hint: "Please try again.",
              code: "server_error",
            },
          }))
          return
        }

        const parser = createParser({
          onEvent(msg: EventSourceMessage) {
            if (!msg.data) return
            try {
              const payload = JSON.parse(msg.data) as AiStreamEvent
              applyEvent(payload)
            } catch (err) {
              console.error("[ai-stream] invalid event:", err)
            }
          },
        })

        const reader = response.body.getReader()
        const decoder = new TextDecoder()
        while (true) {
          const { done, value } = await reader.read()
          if (done) break
          parser.feed(decoder.decode(value, { stream: true }))
        }
        sseBodyFullyRead = true
      } catch (err) {
        if ((err as Error)?.name !== "AbortError") {
          const normalized = classifyClientError(err)
          setState((prev) => ({
            ...prev,
            error: normalized,
          }))
        }
      } finally {
        cancelTextRaf()
        setState((prev) => {
          const extra = textPendingRef.current
          textPendingRef.current = ""
          return {
            ...prev,
            ...(extra ? { text: prev.text + extra } : {}),
            streaming: false,
          }
        })
        if (abortRef.current === controller) abortRef.current = null
        if (sseBodyFullyRead && opts?.onDone) {
          try {
            await opts.onDone()
          } finally {
            setState(EMPTY_STATE)
          }
        }
      }
    },
    [applyEvent, cancelTextRaf],
  )

  const cancel = useCallback(() => {
    abortRef.current?.abort()
    abortRef.current = null
    cancelTextRaf()
    textPendingRef.current = ""
    setState((prev) => ({ ...prev, streaming: false }))
  }, [cancelTextRaf])

  return useMemo(
    () => ({ state, send, cancel, reset }),
    [state, send, cancel, reset],
  )
}
