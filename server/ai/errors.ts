/**
 * AI-layer error normalisation.
 *
 * Every error thrown inside the `/api/ai/chat` pipeline (Anthropic SDK errors,
 * MCP tool errors, build failures, timeouts, network blips, etc.) is funneled
 * through `normalizeAiError()` before it reaches the user.  The result is a
 * `NormalizedAiError` with:
 *
 *   - `code`        — stable machine-readable tag (use in UI for icon/style).
 *   - `userMessage` — a short, plain-English sentence we're happy to show
 *                     directly to an end user.  Never includes JSON, stack
 *                     traces, HTTP status codes, or API request IDs.
 *   - `hint`        — optional follow-up sentence ("what to do next").
 *   - `debug`       — the original error message, for server logs only.
 *
 * The client receives `code`, `userMessage`, and `hint` over SSE and renders
 * them.  `debug` stays on the server.
 *
 * Add a new `code` when a new failure surface becomes common enough to deserve
 * its own copy / icon.  Always keep the `userMessage` short and actionable.
 */
import Anthropic from "@anthropic-ai/sdk"

import { McpToolError } from "./mcp-client"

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
  /**
   * Onenexium-side credit balance hit zero mid-stream — distinct from
   * `anthropic_credit_exhausted` (Anthropic's own quota). Emitted by the
   * Credit Management Engine's per-100-tokens budget check.
   */
  | "credit_exhausted"
  | "unknown"

export interface NormalizedAiError {
  /** Stable tag for UI routing (icon, colour, hint). */
  code: AiErrorCode
  /** One-line, user-facing message in plain English.  Safe to render as-is. */
  userMessage: string
  /** Optional "what to do next" follow-up.  May be undefined. */
  hint?: string
  /** HTTP status (for context).  Not shown to users. */
  status?: number
  /** Raw original error text.  For server logs only. */
  debug: string
  /** Provider request id when available, for support triage. */
  requestId?: string
}

// ---------------------------------------------------------------------------
// Classifiers
// ---------------------------------------------------------------------------

const CREDIT_LOW_RE = /credit balance is too low|insufficient_quota|insufficient_credits/i
const QUOTA_RE = /quota|usage limit exceeded/i
const OVERLOADED_RE = /overloaded|service unavailable/i

/**
 * Build a `NormalizedAiError`, omitting optional fields that are undefined.
 * Needed because tsconfig has `exactOptionalPropertyTypes` enabled — we can't
 * assign `status: undefined` to a `status?: number` field.
 */
function make(
  code: AiErrorCode,
  userMessage: string,
  debug: string,
  extras: {
    hint?: string | undefined
    status?: number | undefined | null
    requestId?: string | null | undefined
  } = {},
): NormalizedAiError {
  const out: NormalizedAiError = { code, userMessage, debug }
  if (extras.hint) out.hint = extras.hint
  if (typeof extras.status === "number") out.status = extras.status
  if (typeof extras.requestId === "string" && extras.requestId.length > 0) {
    out.requestId = extras.requestId
  }
  return out
}

function classifyAnthropic(
  err: InstanceType<typeof Anthropic.APIError>,
): NormalizedAiError {
  const body = (err.error ?? {}) as {
    error?: { type?: string; message?: string }
    message?: string
    type?: string
  }
  const innerMessage =
    body?.error?.message ?? body?.message ?? err.message ?? ""
  const innerType = body?.error?.type ?? body?.type ?? err.type ?? null
  const requestId = err.requestID ?? undefined
  const debug = err.message
  const status = err.status ?? undefined
  const ctx = { status, requestId } as const

  // Specific: credit balance exhausted (invalid_request_error, but we want to
  // surface it as its own code so the UI can nudge toward billing).
  if (CREDIT_LOW_RE.test(innerMessage) || CREDIT_LOW_RE.test(err.message)) {
    return make(
      "anthropic_credit_exhausted",
      "The AI service is out of credits.",
      debug,
      {
        ...ctx,
        hint: "An admin needs to top up the Anthropic account before the builder can continue.",
      },
    )
  }

  if (err instanceof Anthropic.RateLimitError || err.status === 429) {
    return make("anthropic_rate_limit", "The AI is rate-limited.", debug, {
      ...ctx,
      hint: "Please wait a few seconds and try again.",
    })
  }

  // 529 is Anthropic's "overloaded" status.
  if (err.status === 529 || OVERLOADED_RE.test(innerMessage)) {
    return make(
      "anthropic_overloaded",
      "The AI is under heavy load right now.",
      debug,
      { ...ctx, hint: "Try again in a moment — your prompt is intact." },
    )
  }

  if (err instanceof Anthropic.AuthenticationError || err.status === 401) {
    return make(
      "anthropic_auth",
      "The AI service key is invalid or missing.",
      debug,
      {
        ...ctx,
        hint: "An admin needs to update the API key before the builder can run.",
      },
    )
  }

  if (err instanceof Anthropic.PermissionDeniedError || err.status === 403) {
    return make("anthropic_auth", "The AI service denied this request.", debug, {
      ...ctx,
      hint: "An admin needs to check the API key permissions.",
    })
  }

  if (
    err instanceof Anthropic.APIConnectionTimeoutError ||
    err instanceof Anthropic.APIConnectionError
  ) {
    return make(
      "anthropic_timeout",
      "We couldn't reach the AI service.",
      debug,
      { ...ctx, hint: "Please try again — your prompt is intact." },
    )
  }

  if (err instanceof Anthropic.InternalServerError || (err.status ?? 0) >= 500) {
    return make(
      "anthropic_unavailable",
      "The AI service is temporarily unavailable.",
      debug,
      { ...ctx, hint: "Please try again in a moment." },
    )
  }

  if (QUOTA_RE.test(innerMessage)) {
    return make(
      "anthropic_credit_exhausted",
      "The AI service quota is exhausted.",
      debug,
      { ...ctx, hint: "An admin needs to raise the quota or add credits." },
    )
  }

  // 400-ish bad request — usually a prompt or tool arg that didn't fit.
  if ((err.status ?? 0) >= 400 && (err.status ?? 0) < 500) {
    return make("anthropic_bad_request", "The AI rejected that request.", debug, {
      ...ctx,
      hint:
        innerType === "invalid_request_error"
          ? "Try rephrasing your message or shortening long attachments."
          : "Please try again with a different message.",
    })
  }

  return make(
    "unknown",
    "The AI service returned an unexpected error.",
    debug,
    { ...ctx, hint: "Please try again in a moment." },
  )
}

function truncateMcpDetail(msg: string, max = 280): string {
  const t = msg.trim()
  if (t.length <= max) return t
  return `${t.slice(0, max)}…`
}

/** Cloudflare / reverse-proxy timeouts and gateway responses — usually transient vs app 500. */
function isTransientGatewayStatus(status: number): boolean {
  if (status === 502 || status === 503 || status === 504) return true
  /** Cloudflare 520–530 family + common extended codes */
  if (status >= 520 && status <= 530) return true
  return false
}

function classifyMcp(err: McpToolError): NormalizedAiError {
  const status = err.status ?? undefined
  const debug = `[${err.namespace ?? "?"}.${err.tool}] ${err.message}`
  const fromCore = err.message?.trim() ?? ""

  if (status === undefined || status === null) {
    return make(
      "mcp_unreachable",
      "We couldn't reach the builder service.",
      debug,
      { hint: "Please try again shortly." },
    )
  }

  if (isTransientGatewayStatus(status)) {
    return make(
      "mcp_unreachable",
      "We couldn't reach the builder service.",
      debug,
      {
        status,
        hint:
          fromCore.length > 0
            ? `${truncateMcpDetail(fromCore)} Retry shortly. If this keeps happening, check MCP_BASE_URL, AI core health, and any proxy (e.g. Cloudflare) in front of it.`
            : "Retry shortly. If this keeps happening, check MCP_BASE_URL and AI core or proxy logs.",
      },
    )
  }

  if (status === 401) {
    return make(
      "mcp_unauthorized",
      "The builder service rejected our credentials.",
      debug,
      { status, hint: "An admin needs to rotate the MCP auth token." },
    )
  }
  if (status === 403) {
    return make(
      "mcp_forbidden",
      "The builder refused this action on your project.",
      debug,
      {
        status,
        hint: "This is usually a scope issue — please refresh and try again.",
      },
    )
  }
  if (status === 404) {
    return make(
      "mcp_not_found",
      "The builder couldn't find a resource for this request.",
      debug,
      { status },
    )
  }
  if (status === 429) {
    return make(
      "anthropic_rate_limit",
      "The builder is rate-limited.",
      debug,
      { status, hint: "Please wait a moment and try again." },
    )
  }

  return make(
    "mcp_server_error",
    "The builder service hit an internal error.",
    debug,
    {
      status,
      hint:
        fromCore.length > 0
          ? `${truncateMcpDetail(fromCore)} (Check AI core logs and MCP_BASE_URL if this persists.)`
          : "Please try again — we'll retry transient failures automatically.",
    },
  )
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export function normalizeAiError(err: unknown): NormalizedAiError {
  if (err instanceof Anthropic.APIError) return classifyAnthropic(err)
  if (err instanceof McpToolError) return classifyMcp(err)

  if (err instanceof Error) {
    const msg = err.message || String(err)
    if (err.name === "AbortError" || /aborted/i.test(msg)) {
      return make("aborted", "Generation was cancelled.", msg)
    }
    if (/timeout|timed out/i.test(msg)) {
      return make("timeout", "The request timed out.", msg, {
        hint: "Please try again.",
      })
    }
    if (/fetch failed|ENOTFOUND|ECONNREFUSED|ECONNRESET|EAI_AGAIN|network/i.test(msg)) {
      return make(
        "network",
        "Network error while talking to the AI service.",
        msg,
        { hint: "Please try again in a moment." },
      )
    }
    if (CREDIT_LOW_RE.test(msg)) {
      return make(
        "anthropic_credit_exhausted",
        "The AI service is out of credits.",
        msg,
        {
          hint: "An admin needs to top up the Anthropic account before the builder can continue.",
        },
      )
    }
  }

  return make(
    "unknown",
    "Something went wrong with the AI response.",
    err instanceof Error ? err.message : String(err),
    { hint: "Please try again in a moment." },
  )
}

/**
 * Helper used when a tool call fails mid-turn.  Returns a short, plain-English
 * string suitable for both the assistant's tool_result payload (which Claude
 * reads) and the UI's `tool_error` event.
 *
 * We deliberately omit the debug text here because it ends up in the model's
 * context — keep it concise so we don't waste tokens.
 */
export function normalizeToolErrorMessage(err: unknown): string {
  const n = normalizeAiError(err)
  return n.hint ? `${n.userMessage} (${n.hint})` : n.userMessage
}
