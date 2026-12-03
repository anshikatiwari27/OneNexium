import Anthropic from "@anthropic-ai/sdk"
import { eq } from "drizzle-orm"

import { getDb } from "@/server/db/client"
import { aiGenerationRuns, projectMessages, projects } from "@/server/db/schema"
import { assembleContext } from "@/server/ai/context"
import { mintMcpToken } from "@/server/ai/mcp-token"
import { normalizeAiError, normalizeToolErrorMessage } from "@/server/ai/errors"
import { callToolByName, TOOL_NAMESPACE } from "@/server/ai/mcp-client"
import { estimateCostCents, selectModelForMode } from "@/server/ai/model-routing"
import { buildWithHealing } from "@/server/ai/self-healing"
import { syncProjectToAwsBeforeBuild } from "@/server/ai/sync-project-to-s3"
import { classifyIntent } from "@/server/ai/intent-classifier"
import { getToolSchemas } from "@/server/ai/tool-schemas"
import { flushLangfuse, startTrace } from "@/server/ai/langfuse"
import { startSseKeepalive } from "@/server/ai/sse-heartbeat"
import type { AiSseEvent } from "@/server/ai/sse"
import { createCreditStreamMeter } from "@/server/billing/ai-stream-meter"
import { linkSessionToRun } from "@/server/billing/reservations"

type ProjectBuilderEmit = (payload: AiSseEvent) => void

export interface RunInput {
  userId: string
  projectId: string
  workspaceId: string | null
  userMessage: string
  apiKey: string
  emit: ProjectBuilderEmit
  close: () => void
  isClosed?: () => boolean
  /**
   * Optional reservation id from the Credit Management Engine. Set by
   * `app/api/ai/chat/route.ts` when `CREDITS_ENGINE_ENABLED=1`.
   * Step 6 uses it to call `markSessionUsage()` mid-stream. Step 5/7 use
   * it from the route only — the runner does not have to read it yet.
   */
  creditSessionId?: string | null
}

export type AgentTurnResult = {
  ok: boolean
  liveUrl: string | null
  runId: string | null
  lastError?: string
  terminalError?: { code: string; userMessage: string; hint?: string }
}

export async function runAgentTurn(input: RunInput): Promise<AgentTurnResult> {
  const db = getDb()
  const startedAt = Date.now()
  let runId: string | null = null

  const [userRow] = await db
    .insert(projectMessages)
    .values({
      projectId: input.projectId,
      role: "user",
      content: input.userMessage,
    })
    .returning({ id: projectMessages.id })
  const userMessageId = userRow?.id ?? null

  const intent = classifyIntent(input.userMessage)

  const { systemPrompt, mcpToken, history, snapshot } = await assembleContext({
    userId: input.userId,
    projectId: input.projectId,
    workspaceId: input.workspaceId,
    intent,
  })

  const toolSchemas = getToolSchemas(intent === "question" ? "question" : "agent")
  const maxRounds = intent === "question"
    ? 3
    : parseInt(process.env.AI_MAX_ROUNDS ?? "30", 10) || 30
  const maxTokens = intent === "question" ? 1024 : 32768

  const { tier, id: modelId } = await selectModelForMode("building", input.userMessage, history)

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
    name: "project-builder",
    userId: input.userId,
    projectId: input.projectId,
    runId: runId ?? "unknown",
    metadata: { modelId, tier, userMessageId },
  })
  try {
    trace.update({ input: input.userMessage })
  } catch {
    // no-op trace
  }

  // Best-effort link from `credit_sessions` → this `ai_generation_runs` row
  // so admin tooling can join the two without a guess. No-op when the
  // engine is off (`creditSessionId` is null) — see ai-chat-reservation.ts.
  if (input.creditSessionId && runId) {
    void linkSessionToRun(input.creditSessionId, runId, trace.id ?? null)
  }

  const client = new Anthropic({ apiKey: input.apiKey })

  let conversation: Anthropic.Messages.MessageParam[] = [
    ...(history as Anthropic.Messages.MessageParam[]),
    { role: "user", content: input.userMessage },
  ]

  let totalInputTokens = 0
  let totalOutputTokens = 0
  const toolCallsSummary: Array<Record<string, unknown>> = []
  let assistantTextBuffer = ""
  let deployedLiveUrl: string | null = null
  let lastError: string | null = null
  let buildJobId: string | null = null
  let filesWritten = 0

  /*
   * Credit Management Engine — mid-stream BPE meter. Created only when the
   * route handed us a reservation id; otherwise (`CREDITS_ENGINE_ENABLED`
   * off, or the reserve call already short-circuited) the runner streams
   * unchanged. Calls `markSessionUsage` every ~100 output tokens; if the
   * projected charge exceeds the wallet's headroom, signals an abort
   * which the round loop honours by emitting a `credit_exhausted` SSE
   * error and breaking out before the next round starts.
   */
  const creditMeter = input.creditSessionId
    ? createCreditStreamMeter({ sessionId: input.creditSessionId })
    : null

  let stopSseKeepalive: (() => void) | undefined
  try {
    stopSseKeepalive = startSseKeepalive(input.emit)

    input.emit({ type: "mode_change", mode: "building", message: "Building your site…" })

    let round = 0
    for (; round < maxRounds; round++) {
      if (input.isClosed?.()) break
      if (creditMeter?.aborted) break

      if (round >= maxRounds - 3 && round > 0) {
        const roundsLeft = maxRounds - round
        conversation = [
          ...conversation,
          {
            role: "user" as const,
            content: `[System: You have ${roundsLeft} round${roundsLeft === 1 ? "" : "s"} remaining. If you haven't called trigger_build yet, prioritize finishing essential files and triggering the build now. You can batch multiple write_file calls in a single response.]`,
          },
        ]
      }

      const stream = client.messages.stream({
        model: modelId,
        max_tokens: maxTokens,
        system: systemPrompt,
        tools: toolSchemas,
        messages: conversation,
      })

      let roundText = ""
      const toolUseIndexToId = new Map<number, string>()
      const toolInputBuffers = new Map<string, string>()

      for await (const event of stream) {
        if (creditMeter && (await creditMeter.observe(event))) {
          // Best-effort cancel of the in-flight HTTP request; the iterator
          // will end cleanly and we break out below.
          try {
            stream.controller.abort()
          } catch {
            // Already aborted / not abortable — irrelevant; we're leaving.
          }
          break
        }

        if (event.type === "content_block_start" && event.content_block) {
          if (event.content_block.type === "tool_use") {
            toolUseIndexToId.set(event.index, event.content_block.id)
            toolInputBuffers.set(event.content_block.id, "")
            input.emit({
              type: "tool_start",
              id: event.content_block.id,
              tool: event.content_block.name,
            })
          }
        } else if (event.type === "content_block_delta" && event.delta) {
          if (event.delta.type === "text_delta") {
            roundText += event.delta.text
            input.emit({ type: "text", content: event.delta.text })
          } else if (event.delta.type === "input_json_delta") {
            const id = toolUseIndexToId.get(event.index)
            if (id) {
              const current = toolInputBuffers.get(id) ?? ""
              toolInputBuffers.set(id, current + event.delta.partial_json)
              input.emit({ type: "tool_input", id, delta: event.delta.partial_json })
            }
          }
        }
      }

      if (creditMeter?.aborted) {
        /*
         * Wallet ran out mid-stream. Charge the user for the partial work
         * (route's `.then` settle reads the totals from `aiGenerationRuns`,
         * which we update below before breaking). Emit a CREDIT_EXHAUSTED
         * SSE error so the UI can surface the "buy credits" CTA.
         */
        input.emit({
          type: "error",
          code: "credit_exhausted",
          message:
            "You've run out of credits — your last reply may be cut short. Top up to continue.",
          hint: "Add credits from the navbar to keep going.",
        })
        totalInputTokens += creditMeter.inputTokens
        totalOutputTokens += creditMeter.outputTokens
        assistantTextBuffer += roundText
        lastError = "credit_exhausted"
        break
      }

      const final = await stream.finalMessage()
      totalInputTokens += final.usage?.input_tokens ?? 0
      totalOutputTokens += final.usage?.output_tokens ?? 0
      creditMeter?.recordRoundFinal(final.usage ?? null)
      assistantTextBuffer += roundText

      const toolUses = final.content.filter(
        (b): b is Anthropic.Messages.ToolUseBlock => b.type === "tool_use",
      )

      if (toolUses.length === 0) {
        break
      }

      conversation = [...conversation, { role: "assistant", content: final.content }]

      const toolResults: Anthropic.Messages.ToolResultBlockParam[] = []
      for (const use of toolUses) {
        if (input.isClosed?.()) break
        const namespace = TOOL_NAMESPACE[use.name]
        const started = Date.now()
        const toolRecord: Record<string, unknown> = {
          id: use.id,
          name: use.name,
          namespace: namespace ?? null,
          startedAt: started,
        }

        const args: Record<string, unknown> = {
          ...(use.input as Record<string, unknown>),
        }
        if (!args.project_id) args.project_id = input.projectId

        if (!namespace) {
          const msg = `Unknown tool ${use.name}`
          input.emit({
            type: "tool_error",
            id: use.id,
            error: msg,
            code: "unknown",
          })
          toolResults.push({
            type: "tool_result",
            tool_use_id: use.id,
            content: msg,
            is_error: true,
          })
          toolRecord.ok = false
          toolRecord.error = msg
          toolCallsSummary.push(toolRecord)
          continue
        }

        try {
          if (use.name === "trigger_build") {
            await syncProjectToAwsBeforeBuild({
              projectId: input.projectId,
              mcpToken,
              emit: input.emit,
            })
          }
          const result = await callToolByName(use.name, args, {
            token: mcpToken,
            timeoutMs: use.name === "trigger_build" ? 60_000 : 30_000,
          })

          const durationMs = Date.now() - started
          toolRecord.ok = true
          toolRecord.durationMs = durationMs
          toolCallsSummary.push(toolRecord)

          input.emit({
            type: "tool_complete",
            id: use.id,
            durationMs,
            ok: true,
            result,
          })

          if (use.name === "write_file") {
            filesWritten++
            input.emit({
              type: "status",
              message: `Writing files… (${filesWritten} file${filesWritten === 1 ? "" : "s"} written)`,
            })
          }

          if (use.name === "trigger_build" && typeof result === "object" && result !== null) {
            const rec = result as Record<string, unknown>
            if (typeof rec.jobId === "string") buildJobId = rec.jobId
          }

          toolResults.push({
            type: "tool_result",
            tool_use_id: use.id,
            content:
              typeof result === "string"
                ? result
                : JSON.stringify(result ?? { ok: true }),
          })
        } catch (err) {
          const durationMs = Date.now() - started
          const normalized = normalizeAiError(err)
          toolRecord.ok = false
          toolRecord.durationMs = durationMs
          toolRecord.error = normalized.debug
          toolRecord.errorCode = normalized.code
          toolCallsSummary.push(toolRecord)
          lastError = normalized.code
          console.error(
            `[ai/chat] tool ${use.name} failed [${normalized.code}]:`,
            normalized.debug,
          )
          input.emit({
            type: "tool_error",
            id: use.id,
            error: normalized.userMessage,
            code: normalized.code,
          })
          toolResults.push({
            type: "tool_result",
            tool_use_id: use.id,
            content: normalizeToolErrorMessage(err),
            is_error: true,
          })
        }
      }

      if (final.stop_reason === "end_turn" && toolUses.length === 0) {
        break
      }

      conversation = [...conversation, { role: "user", content: toolResults }]
    }

    if (round >= maxRounds && !buildJobId) {
      input.emit({
        type: "status",
        message:
          "The builder used all available rounds. Some files may be incomplete — send a follow-up message to continue.",
      })
    }

    if (buildJobId) {
      input.emit({ type: "status", message: "Build started. Polling status…" })
      const mcpTokenForHealing = await mintMcpToken({
        userId: input.userId,
        workspaceId: input.workspaceId,
        projectId: input.projectId,
        ttlSeconds: 30 * 60,
      })
      const verdict = await buildWithHealing({
        firstJobId: buildJobId,
        projectId: input.projectId,
        context: snapshot,
        mcpToken: mcpTokenForHealing,
        anthropicApiKey: input.apiKey,
        emit: input.emit,
      })

      if (verdict.ok) {
        const subdomain = snapshot.project.subdomain || snapshot.project.id
        const appsDomain = process.env.APPS_DOMAIN?.trim() || "sites.onenexium.com"
        const previewUrl =
          verdict.previewUrl ||
          `https://${subdomain}-preview.${appsDomain}`
        deployedLiveUrl = previewUrl

        await db
          .update(projects)
          .set({ previewUrl, status: "preview_ready", lastEditedAt: new Date() })
          .where(eq(projects.id, input.projectId))

        const cleanBuildJobId = buildJobId?.includes(":") ? buildJobId.split(":").pop()! : buildJobId
        try {
          await callToolByName(
            "save_project_state",
            {
              project_id: input.projectId,
              status: "preview_ready",
              preview_url: previewUrl,
              preview_build_job_id: cleanBuildJobId,
            },
            { token: mcpTokenForHealing, timeoutMs: 15_000 },
          )
        } catch (err) {
          console.warn("[ai/chat] save_project_state after build failed:", err)
        }

        input.emit({ type: "preview_url", url: previewUrl })
      } else {
        const count = verdict.lastErrors?.errors.length ?? 0
        input.emit({
          type: "error",
          code: "build_failed",
          message:
            count > 0
              ? `Build failed after ${verdict.attempts} attempts — ${count} error${count === 1 ? "" : "s"} remained.`
              : `Build failed after ${verdict.attempts} attempts.`,
          hint: "Try adjusting your request or ask me to retry the build.",
        })
        lastError = "build_failed"
      }
    }

    const durationMs = Date.now() - startedAt
    const totalCostCents = estimateCostCents(tier, totalInputTokens, totalOutputTokens)

    const finalMode = deployedLiveUrl ? "done" : lastError ? "building" : "done"
    await db
      .update(projects)
      .set({ builderMode: finalMode, lastEditedAt: new Date() })
      .where(eq(projects.id, input.projectId))

    await db
      .insert(projectMessages)
      .values({
        projectId: input.projectId,
        role: "assistant",
        content: assistantTextBuffer || "(no text output)",
        tokenCount: totalOutputTokens,
        metadata: {
          model: modelId,
          toolCalls: toolCallsSummary,
          liveUrl: deployedLiveUrl,
        },
      })

    if (runId) {
      await db
        .update(aiGenerationRuns)
        .set({
          inputTokens: totalInputTokens,
          outputTokens: totalOutputTokens,
          totalCostCents,
          toolCallsJson: toolCallsSummary,
          durationMs,
          status: lastError ? "failed" : "succeeded",
          traceId: trace.id ?? null,
        })
        .where(eq(aiGenerationRuns.id, runId))
    }

    input.emit({ type: "mode_change", mode: finalMode, message: deployedLiveUrl ? "Build complete!" : "Build finished." })
    input.emit({ type: "done", runId: runId ?? "" })
    return {
      ok: !lastError,
      liveUrl: deployedLiveUrl,
      runId: runId,
      ...(lastError ? { lastError } : {}),
    }
  } catch (err) {
    const normalized = normalizeAiError(err)
    console.error(
      `[ai/chat] agent turn failed [${normalized.code}]${normalized.requestId ? ` req=${normalized.requestId}` : ""}:`,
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
          .set({
            status: "failed",
            durationMs: Date.now() - startedAt,
            toolCallsJson: toolCallsSummary,
          })
          .where(eq(aiGenerationRuns.id, runId))
      } catch {
        // swallow
      }
    }
    return {
      ok: false,
      liveUrl: null,
      runId: runId,
      ...(lastError ? { lastError } : {}),
      terminalError: {
        code: normalized.code,
        userMessage: normalized.userMessage,
        ...(normalized.hint != null && normalized.hint !== ""
          ? { hint: normalized.hint }
          : {}),
      },
    }
  } finally {
    stopSseKeepalive?.()
    await flushLangfuse()
    input.close()
  }
}
