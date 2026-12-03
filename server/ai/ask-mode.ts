/**
 * Ask Mode engine — gathers detailed requirements from the user before building.
 *
 * The AI asks 3-5 clarifying questions, then follows up until requirements are
 * complete. When the AI determines it has enough info, it emits a requirements
 * summary and a `mode_change` event to signal readiness for Planning Mode.
 */
import Anthropic from "@anthropic-ai/sdk"
import { eq } from "drizzle-orm"

import { getDb } from "@/server/db/client"
import { aiGenerationRuns, projectMessages, projects } from "@/server/db/schema"
import { normalizeAiError } from "@/server/ai/errors"
import { selectModelForMode } from "@/server/ai/model-routing"
import { buildAskModeSystemPrompt } from "@/server/ai/prompts/system-v1"
import { startSseKeepalive } from "@/server/ai/sse-heartbeat"
import { startTrace, flushLangfuse } from "@/server/ai/langfuse"
import type { RunInput, AgentTurnResult } from "@/server/ai/run-agent-turn"
import { createCreditStreamMeter } from "@/server/billing/ai-stream-meter"
import { linkSessionToRun } from "@/server/billing/reservations"

interface ParsedQuestion {
  question: string
  options: string[]
}

interface ParsedAskResponse {
  introText: string
  questions: ParsedQuestion[]
  persistText: string
}

function parseAskModeResponse(raw: string): ParsedAskResponse {
  const cleaned = raw
    .replace("[AWAITING_ANSWERS]", "")
    .replace("[REQUIREMENTS_COMPLETE]", "")
    .trim()

  const fenceRx = /```(?:questions|json)?\s*\n([\s\S]*?)\n\s*```/
  const fenceMatch = raw.match(fenceRx)

  if (!fenceMatch?.[1]) {
    console.log("[ask-mode] no questions fence found in response")
    return { introText: cleaned, questions: [], persistText: cleaned }
  }

  try {
    const parsed = JSON.parse(fenceMatch[1]) as unknown
    const arr: Array<Record<string, unknown>> = Array.isArray(parsed)
      ? parsed
      : (parsed && typeof parsed === "object" && Array.isArray((parsed as Record<string, unknown>).questions))
        ? (parsed as Record<string, unknown>).questions as Array<Record<string, unknown>>
        : []

    if (arr.length === 0) throw new Error("empty array")

    const hasQuestionShape = arr.some(
      (item) => (item.q || item.question) && Array.isArray(item.options),
    )
    if (!hasQuestionShape) throw new Error("no question shape found")

    const questions: ParsedQuestion[] = arr
      .filter((item) => (item.q || item.question) && Array.isArray(item.options))
      .map((item) => ({
        question: String(item.q ?? item.question ?? ""),
        options: (item.options as unknown[]).map(String),
      }))

    const fullMatch = fenceMatch[0]
    const fenceStart = raw.indexOf(fullMatch)
    const fenceEndPos = fenceStart + fullMatch.length
    const beforeFence = raw.slice(0, fenceStart).replace("[AWAITING_ANSWERS]", "").replace("[REQUIREMENTS_COMPLETE]", "").trim()
    const afterFence = raw.slice(fenceEndPos).replace("[AWAITING_ANSWERS]", "").replace("[REQUIREMENTS_COMPLETE]", "").trim()
    const persistText = [beforeFence, afterFence].filter(Boolean).join("\n\n")

    console.log(`[ask-mode] parsed ${questions.length} structured questions`)
    return { introText: beforeFence, questions, persistText: persistText || beforeFence }
  } catch (err) {
    console.log("[ask-mode] question parse failed:", (err as Error).message)
    return { introText: cleaned, questions: [], persistText: cleaned }
  }
}

export async function runAskMode(input: RunInput): Promise<AgentTurnResult> {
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
      })
      .from(projects)
      .where(eq(projects.id, input.projectId))
      .limit(1)

    const originalPrompt = projectRow?.prompt ?? input.userMessage

    const recentMessages = await db
      .select({ role: projectMessages.role, content: projectMessages.content })
      .from(projectMessages)
      .where(eq(projectMessages.projectId, input.projectId))
      .orderBy(projectMessages.sentAt)
      .limit(20)

    const history = recentMessages.slice(0, -1)

    const { id: modelId } = await selectModelForMode("asking", input.userMessage)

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
      name: "ask-mode",
      userId: input.userId,
      projectId: input.projectId,
      runId: runId ?? "unknown",
      metadata: { modelId, mode: "ask" },
    })

    // Backfill the credit-session ↔ run link so admin tooling can join
    // the two by `aiRunId`. No-op when the engine is off.
    if (input.creditSessionId && runId) {
      void linkSessionToRun(input.creditSessionId, runId, trace.id ?? null)
    }

    const systemPrompt = buildAskModeSystemPrompt(originalPrompt, null, history)

    const anthropicHistory: Anthropic.Messages.MessageParam[] = recentMessages.map(
      (m) => ({
        role: m.role === "assistant" ? ("assistant" as const) : ("user" as const),
        content: m.content,
      }),
    )

    const client = new Anthropic({ apiKey: input.apiKey })

    stopKeepalive = startSseKeepalive(input.emit)

    input.emit({ type: "mode_change", mode: "asking", message: "Gathering requirements..." })

    const stream = client.messages.stream({
      model: modelId,
      max_tokens: 2048,
      system: systemPrompt,
      messages: anthropicHistory,
    })

    /*
     * Credit Management Engine — mid-stream BPE meter (see run-agent-turn.ts
     * for design notes). Single-round mode, so the meter only triggers if a
     * single answer overshoots the reservation; otherwise the final settle
     * in route.ts handles the charge.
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

    const requirementsComplete = assistantText.includes("[REQUIREMENTS_COMPLETE]")

    const parsed = parseAskModeResponse(assistantText)

    if (parsed.introText) {
      input.emit({ type: "text", content: parsed.introText })
    }

    if (parsed.questions.length > 0) {
      for (let i = 0; i < parsed.questions.length; i++) {
        const q = parsed.questions[i]!
        input.emit({
          type: "ai_question",
          questionIndex: i,
          totalQuestions: parsed.questions.length,
          question: q.question,
          options: q.options,
        })
      }
    }

    await db.insert(projectMessages).values({
      projectId: input.projectId,
      role: "assistant",
      content: parsed.persistText,
      tokenCount: outputTokens,
      metadata: { model: modelId, mode: "ask" },
    })

    if (requirementsComplete) {
      const summaryMatch = assistantText.match(
        /##\s*Requirements?\s*Summary\s*\n([\s\S]*?)(?:\[REQUIREMENTS_COMPLETE\]|$)/i,
      )
      const requirementsSummary = summaryMatch?.[1]?.trim() ?? parsed.persistText

      const existingContext =
        (projectRow?.builderContext as Record<string, unknown> | null) ?? {}
      await db
        .update(projects)
        .set({
          builderMode: "ask_complete",
          builderContext: {
            ...existingContext,
            requirementsSummary,
          },
          lastEditedAt: new Date(),
        })
        .where(eq(projects.id, input.projectId))

      input.emit({
        type: "mode_change",
        mode: "ask_complete",
        message: "Requirements gathered. Ready to plan your project.",
      })
    } else {
      await db
        .update(projects)
        .set({ builderMode: "asking", lastEditedAt: new Date() })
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
    console.error(`[ask-mode] failed [${normalized.code}]:`, normalized.debug)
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
