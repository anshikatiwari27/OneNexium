/**
 * Planning Mode engine — produces a structured build plan from gathered requirements.
 *
 * Uses Opus tier for highest-quality architectural decisions. Parses a JSON plan
 * from Claude's response, stores it in `builderContext.plan`, and emits
 * `plan_ready` + `mode_change` events.
 */
import Anthropic from "@anthropic-ai/sdk"
import { eq } from "drizzle-orm"

import { getDb } from "@/server/db/client"
import { aiGenerationRuns, projectMessages, projects } from "@/server/db/schema"
import { normalizeAiError } from "@/server/ai/errors"
import { selectModelForMode } from "@/server/ai/model-routing"
import { buildPlanningModeSystemPrompt } from "@/server/ai/prompts/system-v1"
import { startSseKeepalive } from "@/server/ai/sse-heartbeat"
import { startTrace, flushLangfuse } from "@/server/ai/langfuse"
import type { RunInput, AgentTurnResult } from "@/server/ai/run-agent-turn"
import { createCreditStreamMeter } from "@/server/billing/ai-stream-meter"
import { linkSessionToRun } from "@/server/billing/reservations"

type BuilderPlan = {
  pages: Array<{ route: string; name: string; description: string }>
  components: string[]
  styling: { colorScheme: string; fontStyle: string; layout: string }
  features: string[]
  techDecisions: string[]
}

function parsePlanFromResponse(text: string): BuilderPlan | null {
  const jsonMatch = text.match(/```json\s*\n([\s\S]*?)\n```/)
  if (!jsonMatch?.[1]) return null

  try {
    const parsed = JSON.parse(jsonMatch[1]) as Record<string, unknown>
    if (!Array.isArray(parsed.pages)) return null

    return {
      pages: (parsed.pages as Array<Record<string, unknown>>).map((p) => ({
        route: String(p.route ?? "/"),
        name: String(p.name ?? "Untitled"),
        description: String(p.description ?? ""),
      })),
      components: Array.isArray(parsed.components)
        ? parsed.components.map(String)
        : [],
      styling: {
        colorScheme: String(
          (parsed.styling as Record<string, unknown>)?.colorScheme ?? "",
        ),
        fontStyle: String(
          (parsed.styling as Record<string, unknown>)?.fontStyle ?? "",
        ),
        layout: String(
          (parsed.styling as Record<string, unknown>)?.layout ?? "",
        ),
      },
      features: Array.isArray(parsed.features)
        ? parsed.features.map(String)
        : [],
      techDecisions: Array.isArray(parsed.techDecisions)
        ? parsed.techDecisions.map(String)
        : [],
    }
  } catch {
    return null
  }
}

export async function runPlanningMode(
  input: RunInput,
): Promise<AgentTurnResult> {
  const db = getDb()
  const startedAt = Date.now()
  let runId: string | null = null
  let stopKeepalive: (() => void) | undefined

  try {
    const [_userRow] = await db
      .insert(projectMessages)
      .values({
        projectId: input.projectId,
        role: "user",
        content: input.userMessage,
      })
      .returning({ id: projectMessages.id })
    void _userRow

    const [projectRow] = await db
      .select({
        prompt: projects.prompt,
        builderContext: projects.builderContext,
        workspaceId: projects.workspaceId,
      })
      .from(projects)
      .where(eq(projects.id, input.projectId))
      .limit(1)

    const builderCtx =
      (projectRow?.builderContext as Record<string, unknown> | null) ?? {}
    const requirementsSummary =
      (builderCtx.requirementsSummary as string) ?? input.userMessage
    const originalPrompt = projectRow?.prompt ?? ""

    let brand: { name?: string | null; industry?: string | null; brandColor?: string | null; fontStyle?: string | null } | null = null
    if (projectRow?.workspaceId) {
      const { workspaces } = await import("@/server/db/schema")
      const [ws] = await db
        .select({
          name: workspaces.name,
          industry: workspaces.industry,
          brandColor: workspaces.brandColor,
          fontStyle: workspaces.fontStyle,
        })
        .from(workspaces)
        .where(eq(workspaces.id, projectRow.workspaceId))
        .limit(1)
      brand = ws ?? null
    }

    const { id: modelId } = await selectModelForMode("planning", input.userMessage)

    const [runRow] = await db
      .insert(aiGenerationRuns)
      .values({
        projectId: input.projectId,
        userId: input.userId,
        model: modelId,
        status: "running",
      })
      .returning({ id: aiGenerationRuns.id })
    runId = runRow?.id ?? null

    const trace = await startTrace({
      name: "planning-mode",
      userId: input.userId,
      projectId: input.projectId,
      runId: runId ?? "unknown",
      metadata: { modelId, mode: "planning" },
    })

    // Backfill the credit-session ↔ run link so admin tooling can join
    // the two by `aiRunId`. No-op when the engine is off.
    if (input.creditSessionId && runId) {
      void linkSessionToRun(input.creditSessionId, runId, trace.id ?? null)
    }

    const systemPrompt = buildPlanningModeSystemPrompt(
      originalPrompt,
      requirementsSummary,
      brand as Parameters<typeof buildPlanningModeSystemPrompt>[2],
    )

    const recentMessages = await db
      .select({ role: projectMessages.role, content: projectMessages.content })
      .from(projectMessages)
      .where(eq(projectMessages.projectId, input.projectId))
      .orderBy(projectMessages.sentAt)
      .limit(20)

    const anthropicHistory: Anthropic.Messages.MessageParam[] =
      recentMessages.map((m) => ({
        role:
          m.role === "assistant" ? ("assistant" as const) : ("user" as const),
        content: m.content,
      }))

    const client = new Anthropic({ apiKey: input.apiKey })

    stopKeepalive = startSseKeepalive(input.emit)

    input.emit({
      type: "mode_change",
      mode: "planning",
      message: "Creating your build plan...",
    })

    const stream = client.messages.stream({
      model: modelId,
      max_tokens: 4096,
      system: systemPrompt,
      messages: anthropicHistory,
    })

    /*
     * Credit Management Engine — mid-stream BPE meter (see run-agent-turn.ts
     * for design notes). Single-round mode; aborts cleanly on overrun.
     */
    const creditMeter = input.creditSessionId
      ? createCreditStreamMeter({ sessionId: input.creditSessionId })
      : null

    let assistantText = ""
    let inputTokens = 0
    let outputTokens = 0
    let creditExhausted = false

    for await (const event of stream) {
      if (creditMeter && (await creditMeter.observe(event))) {
        try {
          stream.controller.abort()
        } catch {
          // ignore — stream already closing
        }
        creditExhausted = true
        break
      }
      if (event.type === "content_block_delta" && event.delta) {
        if (event.delta.type === "text_delta") {
          assistantText += event.delta.text
          input.emit({ type: "text", content: event.delta.text })
        }
      }
    }

    if (creditExhausted) {
      input.emit({
        type: "error",
        code: "credit_exhausted",
        message:
          "You've run out of credits — your last reply may be cut short. Top up to continue.",
        hint: "Add credits from the navbar to keep going.",
      })
      inputTokens = creditMeter?.inputTokens ?? 0
      outputTokens = creditMeter?.outputTokens ?? 0
    } else {
      const final = await stream.finalMessage()
      inputTokens = final.usage?.input_tokens ?? 0
      outputTokens = final.usage?.output_tokens ?? 0
      creditMeter?.recordRoundFinal(final.usage ?? null)
    }

    const plan = parsePlanFromResponse(assistantText)
    const cleanedText = assistantText.replace("[PLAN_READY]", "").trim()

    await db.insert(projectMessages).values({
      projectId: input.projectId,
      role: "assistant",
      content: cleanedText,
      tokenCount: outputTokens,
      metadata: { model: modelId, mode: "planning", plan },
    })

    if (plan) {
      await db
        .update(projects)
        .set({
          builderMode: "plan_complete",
          builderContext: { ...builderCtx, plan },
          lastEditedAt: new Date(),
        })
        .where(eq(projects.id, input.projectId))

      input.emit({ type: "plan_ready", plan })
      input.emit({
        type: "mode_change",
        mode: "plan_complete",
        message: "Build plan ready for your review.",
      })
    } else {
      await db
        .update(projects)
        .set({ builderMode: "planning", lastEditedAt: new Date() })
        .where(eq(projects.id, input.projectId))

      input.emit({
        type: "status",
        message:
          "Plan generated but couldn't be parsed as structured JSON. You can still approve it or ask for a revision.",
      })
      input.emit({
        type: "mode_change",
        mode: "plan_complete",
      })

      await db
        .update(projects)
        .set({ builderMode: "plan_complete", lastEditedAt: new Date() })
        .where(eq(projects.id, input.projectId))
    }

    const durationMs = Date.now() - startedAt
    if (runId) {
      await db
        .update(aiGenerationRuns)
        .set({
          inputTokens,
          outputTokens,
          durationMs,
          status: creditExhausted ? "failed" : "succeeded",
          traceId: trace.id ?? null,
        })
        .where(eq(aiGenerationRuns.id, runId))
    }

    input.emit({ type: "done", runId: runId ?? "" })
    return {
      ok: !creditExhausted,
      liveUrl: null,
      runId,
      ...(creditExhausted ? { lastError: "credit_exhausted" as const } : {}),
    }
  } catch (err) {
    const normalized = normalizeAiError(err)
    console.error(
      `[planning-mode] failed [${normalized.code}]:`,
      normalized.debug,
    )
    input.emit({
      type: "error",
      message: normalized.userMessage,
      code: normalized.code,
      ...(normalized.hint ? { hint: normalized.hint } : {}),
    })
    if (runId) {
      try {
        await db
          .update(aiGenerationRuns)
          .set({ status: "failed", durationMs: Date.now() - startedAt })
          .where(eq(aiGenerationRuns.id, runId))
      } catch {}
    }
    return {
      ok: false,
      liveUrl: null,
      runId,
      terminalError: {
        code: normalized.code,
        userMessage: normalized.userMessage,
        ...(normalized.hint ? { hint: normalized.hint } : {}),
      },
    }
  } finally {
    stopKeepalive?.()
    await flushLangfuse()
    input.close()
  }
}
