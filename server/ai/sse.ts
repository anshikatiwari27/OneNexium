/**
 * Minimal SSE helper used by `app/api/ai/chat/route.ts`.
 *
 * The event contract is a strict discriminated union — keep it in sync with the
 * frontend parser (`features/project-editor/lib/tool-labels.ts` and
 * `EditorChat.tsx`).  Adding a new event type requires updates in both places.
 *
 * `error` and `tool_error` events carry a stable `code` (see
 * `server/ai/errors.ts#AiErrorCode`) so the UI can style / route by kind
 * without parsing messages.  The `message` field is always a plain-English
 * sentence safe to render directly to users.
 */
import type { AiErrorCode } from "./errors"

export type AiSseEvent =
  | { type: "text"; content: string }
  | { type: "tool_start"; id: string; tool: string; input?: unknown }
  | { type: "tool_input"; id: string; delta: string }
  | { type: "tool_complete"; id: string; durationMs: number; ok: boolean; result?: unknown }
  | { type: "tool_error"; id: string; error: string; code?: AiErrorCode }
  | { type: "healing"; attempt: number; total: number; errorCount: number }
  | { type: "live_url"; url: string }
  | { type: "preview_url"; url: string }
  | { type: "status"; message: string }
  | { type: "mode_change"; mode: string; message?: string }
  | { type: "ai_question"; questionIndex: number; totalQuestions: number; question: string; options: string[] }
  | { type: "plan_ready"; plan: Record<string, unknown> }
  /** Wire keepalive; clients should ignore (see `use-ai-stream.ts`). */
  | { type: "ping" }
  | { type: "error"; message: string; code?: AiErrorCode; hint?: string }
  | { type: "done"; runId: string }

export interface SseHandle {
  readonly stream: ReadableStream<Uint8Array>
  send(event: AiSseEvent): void
  close(): void
  get closed(): boolean
}

/**
 * Creates a ReadableStream + `send(event)` controller.  Safe to `close()` twice.
 * Dropped events after close are silently ignored so route handlers can always
 * run their `finally` block without extra checks.
 */
export function createSseStream(): SseHandle {
  const encoder = new TextEncoder()
  let controller: ReadableStreamDefaultController<Uint8Array> | null = null
  let closed = false

  const stream = new ReadableStream<Uint8Array>({
    start(c) {
      controller = c
    },
    cancel() {
      closed = true
      controller = null
    },
  })

  function send(event: AiSseEvent) {
    if (closed || !controller) return
    const line = `data: ${JSON.stringify(event)}\n\n`
    try {
      controller.enqueue(encoder.encode(line))
    } catch {
      closed = true
    }
  }

  function close() {
    if (closed) return
    closed = true
    try {
      controller?.close()
    } catch {
      // already closed by consumer disconnect
    }
    controller = null
  }

  return {
    stream,
    send,
    close,
    get closed() {
      return closed
    },
  }
}

/**
 * During CodeBuild and S3 sync, the server can go minutes without a natural SSE
 * event. Many load balancers and reverse proxies treat connections as idle after
 * ~60s of no bytes and close them — the browser then shows a generic network
 * error on the same `/api/ai/chat` stream. `runAgentTurn` also emits
 * `type: "ping"` on this interval (and pre-build uses `type: "status"`).
 */
export const SSE_IDLE_HEARTBEAT_MS = 20_000

/** Standard response headers for the SSE stream (no caching + chunked). */
export const SSE_HEADERS: HeadersInit = {
  "Content-Type": "text/event-stream; charset=utf-8",
  "Cache-Control": "no-cache, no-transform",
  Connection: "keep-alive",
  "X-Accel-Buffering": "no",
}
