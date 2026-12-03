/**
 * POST /api/ai/chat — project builder streaming endpoint.
 *
 * Contract:
 *   Request:  { projectId: string, message: string }
 *   Response: text/event-stream with `AiSseEvent` JSON payloads.
 *
 * Flow per turn:
 *   1. Authenticate the session; reject rate-limit breaches with 429.
 *   2. Persist the user's message and start an `ai_generation_runs` row.
 *   3. Assemble the system prompt + file tree + history via `assembleContext`.
 *   4. Run Anthropic `messages.stream` with the full tool belt. Every
 *      `tool_use` is routed to the AI core via `callToolByName`; token
 *      deltas are streamed straight to the client.
 *   5. If Claude emits `trigger_build`, hand off to `buildWithHealing` to
 *      poll status / self-heal / emit `live_url`.
 *   6. Persist the assistant message (with tool-chip metadata) and close the
 *      run.
 */
import { eq } from "drizzle-orm"

import { getDb } from "@/server/db/client"
import { projects } from "@/server/db/schema"
import { WorkspaceError, isWorkspaceError } from "@/server/workspace/errors"
import { requireUserId } from "@/server/workspace/session"
import { bootstrapRuntimeSecrets } from "@/server/secrets/bootstrap-runtime-env"

import { normalizeAiError } from "@/server/ai/errors"
import { checkRateLimit } from "@/server/ai/rate-limit"
import { runAgentTurn, type AgentTurnResult } from "@/server/ai/run-agent-turn"
import { runAskMode } from "@/server/ai/ask-mode"
import { runPlanningMode } from "@/server/ai/planning-mode"
import { createSseStream, SSE_HEADERS } from "@/server/ai/sse"
import type { BuilderModeTier } from "@/server/ai/model-routing"

import {
  releaseForChat,
  reserveForChat,
  settleForChat,
} from "@/server/billing/ai-chat-reservation"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
/** One turn can include Claude + CodeBuild + self-heal (10s polls); 5 min was too short on serverless. */
export const maxDuration = 800

const activeUsers = new Set<string>()

interface RequestBody {
  projectId: string
  message: string
  mode?: "ask" | "plan" | "build" | "confirm_requirements" | "approve_plan"
}

async function parseBody(req: Request): Promise<RequestBody> {
  try {
    const data = (await req.json()) as Partial<RequestBody>
    const projectId = (data?.projectId ?? "").toString().trim()
    const message = (data?.message ?? "").toString().trim()
    const mode = data?.mode as RequestBody["mode"] | undefined
    if (!projectId || !message) {
      throw new WorkspaceError("BAD_REQUEST", "projectId and message are required")
    }
    if (message.length > 12_000) {
      throw new WorkspaceError("BAD_REQUEST", "Message too long")
    }
    return { projectId, message, ...(mode ? { mode } : {}) }
  } catch (err) {
    if (isWorkspaceError(err)) throw err
    throw new WorkspaceError("BAD_REQUEST", "Invalid JSON body")
  }
}

async function assertOwnsProject(userId: string, projectId: string) {
  const db = getDb()
  const [row] = await db
    .select({
      userId: projects.userId,
      workspaceId: projects.workspaceId,
      builderMode: projects.builderMode,
    })
    .from(projects)
    .where(eq(projects.id, projectId))
    .limit(1)
  if (!row) throw new WorkspaceError("NOT_FOUND", "Project not found")
  if (row.userId !== userId) {
    throw new WorkspaceError("FORBIDDEN", "Project belongs to another user")
  }
  return { workspaceId: row.workspaceId, builderMode: row.builderMode }
}

export async function POST(req: Request) {
  try {
    await bootstrapRuntimeSecrets()
  } catch (err) {
    console.error("[ai/chat] secrets bootstrap failed:", err)
  }

  let userId: string
  try {
    userId = await requireUserId()
  } catch {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    })
  }

  let body: RequestBody
  try {
    body = await parseBody(req)
  } catch (err) {
    const message = isWorkspaceError(err) ? err.message : "Invalid request"
    return new Response(JSON.stringify({ error: message }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    })
  }

  let workspaceId: string | null
  let builderMode: string | null
  try {
    ;({ workspaceId, builderMode } = await assertOwnsProject(userId, body.projectId))
  } catch (err) {
    const status = isWorkspaceError(err) && err.code === "NOT_FOUND" ? 404 : 403
    const message = isWorkspaceError(err) ? err.message : "Access denied"
    return new Response(JSON.stringify({ error: message }), {
      status,
      headers: { "Content-Type": "application/json" },
    })
  }

  const limit = await checkRateLimit("chat", userId)
  if (!limit.ok) {
    return new Response(
      JSON.stringify({ error: "Rate limit exceeded", retryAfterMs: limit.retryAfterMs }),
      {
        status: 429,
        headers: {
          "Content-Type": "application/json",
          "Retry-After": Math.ceil(limit.retryAfterMs / 1000).toString(),
        },
      },
    )
  }

  if (activeUsers.has(userId)) {
    return new Response(
      JSON.stringify({ error: "A request is already in progress. Please wait for it to finish." }),
      { status: 429, headers: { "Content-Type": "application/json" } },
    )
  }
  activeUsers.add(userId)

  const apiKey = process.env.ANTHROPIC_API_KEY?.trim()
  if (!apiKey) {
    activeUsers.delete(userId)
    return new Response(
      JSON.stringify({ error: "AI not configured — missing ANTHROPIC_API_KEY." }),
      {
        status: 503,
        headers: { "Content-Type": "application/json" },
      },
    )
  }

  const resolvedMode = body.mode ?? builderMode

  /*
   * Credit Management Engine — pre-flight reservation. Off by default; the
   * helper returns `{ ok: false, kind: "engine_disabled" }` until ops sets
   * `CREDITS_ENGINE_ENABLED=1`. When enabled and the wallet can't cover the
   * worst-case cost, return 402 with code `CREDIT_EXHAUSTED` so the UI can
   * surface the toast + "Buy credits" CTA from the workflow spec.
   */
  const billingMode = mapResolvedModeToBillingTier(resolvedMode)
  const turnId = crypto.randomUUID()
  const reservation = await reserveForChat({
    userId,
    mode: billingMode,
    turnId,
    message: body.message,
  })

  if (!reservation.ok && reservation.kind === "insufficient_funds") {
    activeUsers.delete(userId)
    return new Response(
      JSON.stringify({
        error: {
          code: "CREDIT_EXHAUSTED",
          message:
            "You're out of credits. Top up to keep using the AI builder.",
        },
      }),
      { status: 402, headers: { "Content-Type": "application/json" } },
    )
  }

  // `engine_disabled` and `internal` both fall through with no hold —
  // existing free-mode behaviour is preserved.
  const creditSessionId =
    reservation.ok === true ? reservation.sessionId : null

  const sse = createSseStream()
  const runInput = {
    userId,
    projectId: body.projectId,
    workspaceId,
    userMessage: body.message,
    apiKey,
    emit: sse.send,
    close: sse.close,
    isClosed: () => sse.closed,
    creditSessionId,
  }

  let runner: Promise<unknown>

  if (resolvedMode === "confirm_requirements" || resolvedMode === "approve_plan") {
    const db = getDb()
    if (resolvedMode === "confirm_requirements") {
      runner = (async () => {
        await db
          .update(projects)
          .set({ builderMode: "planning", lastEditedAt: new Date() })
          .where(eq(projects.id, body.projectId))
        return runPlanningMode(runInput)
      })()
    } else {
      runner = (async () => {
        await db
          .update(projects)
          .set({ builderMode: "building", lastEditedAt: new Date() })
          .where(eq(projects.id, body.projectId))
        return runAgentTurn(runInput)
      })()
    }
  } else if (resolvedMode === "asking" || resolvedMode === "ask" || resolvedMode === "ask_complete") {
    runner = runAskMode(runInput)
  } else if (resolvedMode === "planning" || resolvedMode === "plan") {
    runner = runPlanningMode(runInput)
  } else if (resolvedMode === "plan_complete") {
    runner = runPlanningMode(runInput)
  } else if (resolvedMode === "building" || resolvedMode === "build") {
    runner = runAgentTurn(runInput)
  } else {
    runner = runAgentTurn(runInput)
  }

  runner
    .then(async (resultUnknown) => {
      /*
       * Success path. The runners catch their own errors internally and
       * always resolve with an `AgentTurnResult` — never throw. Read the
       * final token totals from `aiGenerationRuns` (written by the runner
       * just before it resolved) and settle the credit session.
       *
       * Wrapped in its own try/catch: settle errors must NOT propagate to
       * the chain's `.catch` handler, which is for runner failures only.
       */
      if (creditSessionId) {
        const result = resultUnknown as AgentTurnResult | undefined
        try {
          await settleForChat({
            sessionId: creditSessionId,
            runId: result?.runId ?? null,
            ...(result?.terminalError
              ? { abortReason: "provider_error" as const }
              : {}),
            ...(result?.lastError ? { lastError: result.lastError } : {}),
          })
        } catch (settleErr) {
          console.error("[ai/chat] settle error (non-fatal):", settleErr)
        }
      }
    })
    .catch(async (err) => {
      const normalized = normalizeAiError(err)
      console.error(
        `[ai/chat] uncaught agent error [${normalized.code}]${normalized.requestId ? ` req=${normalized.requestId}` : ""}:`,
        normalized.debug,
      )
      sse.send({
        type: "error",
        message: normalized.userMessage,
        code: normalized.code,
        ...(normalized.hint ? { hint: normalized.hint } : {}),
      })
      sse.close()
      // Runner threw before/while persisting tokens — release the hold so
      // the user's wallet returns to its pre-reservation state.
      if (creditSessionId) {
        await releaseForChat(creditSessionId, "provider_error")
      }
    })
    .finally(() => {
      activeUsers.delete(userId)
    })

  return new Response(sse.stream, { status: 200, headers: SSE_HEADERS })
}

/**
 * Map the `body.mode | builderMode` string surface to the billing tier the
 * Credit Management Engine knows about. Centralised here because both the
 * route and `reserveForChat()` need the same mapping; keeping it co-located
 * with the only caller avoids a one-liner module.
 */
function mapResolvedModeToBillingTier(
  resolvedMode: string | null | undefined,
): BuilderModeTier {
  switch (resolvedMode) {
    case "asking":
    case "ask":
    case "ask_complete":
      return "asking"
    case "planning":
    case "plan":
    case "plan_complete":
    case "confirm_requirements":
      return "planning"
    case "building":
    case "build":
    case "approve_plan":
      return "building"
    default:
      return "building"
  }
}
