/**
 * First-build pipeline for new projects: MCP scaffold, then a full `runAgentTurn`
 * (Claude, sync, CodeBuild, self-heal). Invoked from `next/server` `after()` so
 * the HTTP handler can return 202 before long-running work (avoids 504s from
 * load balancers with ~60s idle limits).
 */
import { eq } from "drizzle-orm"

import { ensureBuilderProjectScaffolded } from "@/server/ai/bootstrap-builder-project"
import { runAgentTurn } from "@/server/ai/run-agent-turn"
import { normalizeAiError } from "@/server/ai/errors"
import type { AiSseEvent } from "@/server/ai/sse"
import { getDb } from "@/server/db/client"
import { projects } from "@/server/db/schema"
import { bootstrapRuntimeSecrets } from "@/server/secrets/bootstrap-runtime-env"

type ClientTurnError = { code: string; message: string; hint?: string }

function errorFromSseEvent(event: AiSseEvent): ClientTurnError | null {
  if (event.type === "error") {
    return {
      code: (event.code ?? "unknown") as string,
      message: event.message,
      ...(event.hint ? { hint: event.hint } : {}),
    }
  }
  return null
}

export async function executeFirstBootstrapBuild(params: {
  userId: string
  projectId: string
  workspaceId: string | null
  userMessage: string
  apiKey: string
}): Promise<void> {
  const { userId, projectId, workspaceId, userMessage, apiKey } = params
  const db = getDb()

  try {
    await bootstrapRuntimeSecrets()
  } catch (err) {
    console.error("[first-bootstrap] secrets bootstrap (non-fatal):", err)
  }

  try {
    await ensureBuilderProjectScaffolded({ userId, workspaceId, projectId })
  } catch (err) {
    console.error("[first-bootstrap] scaffold failed:", err)
    try {
      await db
        .update(projects)
        .set({ status: "failed", lastEditedAt: new Date() })
        .where(eq(projects.id, projectId))
    } catch {
      // best-effort
    }
    return
  }

  let lastSseError: ClientTurnError | null = null
  const emit = (event: AiSseEvent) => {
    const n = errorFromSseEvent(event)
    if (n) lastSseError = n
  }
  const close = () => {}

  let result
  try {
    result = await runAgentTurn({
      userId,
      projectId,
      workspaceId,
      userMessage,
      apiKey,
      emit,
      close,
    })
  } catch (err) {
    const normalized = normalizeAiError(err)
    console.error("[first-bootstrap] runAgentTurn threw:", normalized.debug)
    try {
      await db
        .update(projects)
        .set({ status: "failed", lastEditedAt: new Date() })
        .where(eq(projects.id, projectId))
    } catch {
      // best-effort
    }
    return
  }

  if (result.ok) {
    if (result.liveUrl) {
      try {
        await db
          .update(projects)
          .set({
            status: "live",
            productionUrl: result.liveUrl,
            lastEditedAt: new Date(),
          })
          .where(eq(projects.id, projectId))
      } catch (e) {
        console.warn("[first-bootstrap] could not set project to live:", e)
      }
    } else {
      try {
        await db
          .update(projects)
          .set({ status: "active", lastEditedAt: new Date() })
          .where(eq(projects.id, projectId))
      } catch {
        // best-effort
      }
    }
    return
  }

  try {
    await db
      .update(projects)
      .set({ status: "failed", lastEditedAt: new Date() })
      .where(eq(projects.id, projectId))
  } catch {
    // best-effort
  }
  console.error(
    "[first-bootstrap] turn did not complete successfully:",
    result.lastError,
    lastSseError,
  )
}
