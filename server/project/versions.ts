import { and, desc, eq } from "drizzle-orm"

import { getDb } from "@/server/db/client"
import {
  aiGenerationRuns,
  buildJobs,
  projectMessages,
  projectSettings,
  projects,
} from "@/server/db/schema"
import { callToolByName, McpToolError } from "@/server/ai/mcp-client"
import { mintMcpToken } from "@/server/ai/mcp-token"
import { WorkspaceError } from "@/server/workspace/errors"

import { requireProjectAccess, requireProjectWriteAccess } from "./access"

export type ProjectVersionDTO = {
  id: string
  createdAt: number
  model: string
  status: "running" | "succeeded" | "failed" | "rate_limited" | "unknown"
  durationMs: number
  inputTokens: number
  outputTokens: number
  build: {
    jobId: string
    status: string
    attempt: number
    startedAt: number
    finishedAt: number | null
    imageUri: string | null
  } | null
  summary: string | null
}

function toEpoch(v: Date | string | number | null | undefined): number {
  if (!v) return 0
  if (v instanceof Date) return v.getTime()
  if (typeof v === "number") return v
  return new Date(v).getTime()
}

function normalizeStatus(raw: string): ProjectVersionDTO["status"] {
  if (raw === "running" || raw === "succeeded" || raw === "failed" || raw === "rate_limited") {
    return raw
  }
  return "unknown"
}

/**
 * Build a lightweight version timeline for the Versions panel. Each row is one
 * AI turn; we attach the closest-in-time build job and the last assistant
 * message (truncated) so users can orient without opening a diff.
 */
export async function listProjectVersions(
  userId: string,
  projectId: string,
  opts?: { limit?: number | undefined },
): Promise<ProjectVersionDTO[]> {
  await requireProjectAccess(userId, projectId)
  const db = getDb()
  const limit = Math.min(Math.max(opts?.limit ?? 40, 1), 200)

  const runs = await db
    .select()
    .from(aiGenerationRuns)
    .where(eq(aiGenerationRuns.projectId, projectId))
    .orderBy(desc(aiGenerationRuns.createdAt))
    .limit(limit)

  if (runs.length === 0) return []

  const builds = await db
    .select()
    .from(buildJobs)
    .where(eq(buildJobs.projectId, projectId))
    .orderBy(desc(buildJobs.startedAt))
    .limit(limit * 2)

  const assistantMessages = await db
    .select({
      id: projectMessages.id,
      content: projectMessages.content,
      sentAt: projectMessages.sentAt,
    })
    .from(projectMessages)
    .where(eq(projectMessages.projectId, projectId))
    .orderBy(desc(projectMessages.sentAt))
    .limit(limit * 2)

  return runs.map((run) => {
    const runTime = toEpoch(run.createdAt)
    const build = builds.find((b) => {
      const bt = toEpoch(b.startedAt)
      return Math.abs(bt - runTime) < 10 * 60 * 1000
    })
    const message = assistantMessages.find((m) => {
      const mt = toEpoch(m.sentAt)
      return mt >= runTime && mt - runTime < 10 * 60 * 1000
    })

    return {
      id: run.id,
      createdAt: runTime,
      model: run.model,
      status: normalizeStatus(run.status),
      durationMs: run.durationMs,
      inputTokens: run.inputTokens,
      outputTokens: run.outputTokens,
      build: build
        ? {
            jobId: build.id,
            status: build.status,
            attempt: build.attempt,
            startedAt: toEpoch(build.startedAt),
            finishedAt: build.finishedAt ? toEpoch(build.finishedAt) : null,
            imageUri: build.imageUri ?? null,
          }
        : null,
      summary: message?.content ? message.content.slice(0, 240) : null,
    }
  })
}

/**
 * Re-deploy a previously-built version by its build job ID.
 * Calls `start_container` with the stored `imageUri` so ECS runs the exact
 * Docker image from that build.
 */
export async function publishVersion(
  userId: string,
  projectId: string,
  buildJobId: string,
): Promise<{ ok: boolean; productionUrl?: string }> {
  const { project } = await requireProjectWriteAccess(userId, projectId)
  const db = getDb()

  const rows = await db
    .select()
    .from(buildJobs)
    .where(
      and(eq(buildJobs.id, buildJobId), eq(buildJobs.projectId, projectId)),
    )
    .limit(1)
  const build = rows[0]
  if (!build) {
    throw new WorkspaceError("NOT_FOUND", "Build not found")
  }
  if (build.status !== "succeeded") {
    throw new WorkspaceError(
      "BAD_REQUEST",
      "Only successful builds can be published.",
    )
  }
  if (!build.imageUri) {
    throw new WorkspaceError(
      "BAD_REQUEST",
      "This build has no deployable image.",
    )
  }

  const latestSettings = await db
    .select({ updatedAt: projectSettings.updatedAt })
    .from(projectSettings)
    .where(eq(projectSettings.projectId, projectId))
    .limit(1)
  const settingsUpdatedAt = latestSettings[0]?.updatedAt
  if (settingsUpdatedAt && build.startedAt && settingsUpdatedAt > build.startedAt) {
    throw new WorkspaceError(
      "BAD_REQUEST",
      "Project settings changed after this build was created. Run a new AI build before publishing so analytics/SEO/indexing updates are included.",
    )
  }

  const token = await mintMcpToken({
    userId,
    projectId,
    ttlSeconds: 5 * 60,
  })

  try {
    const result = await callToolByName<{
      ok?: boolean
      productionUrl?: string
      message?: string
    }>(
      "promote_preview_to_live",
      { project_id: projectId, image_uri: build.imageUri },
      { token, timeoutMs: 300_000 },
    )

    if (!result.ok) {
      throw new WorkspaceError(
        "SERVER",
        result.message ?? "Deployment failed",
      )
    }

    const subdomain = project.subdomain || project.id
    const appsDomain =
      process.env.APPS_DOMAIN?.trim() || "sites.onenexium.com"
    const productionUrl =
      result.productionUrl ||
      project.productionUrl ||
      `https://${subdomain}.${appsDomain}`

    await db
      .update(projects)
      .set({
        status: "live",
        productionUrl,
        liveBuildJobId: buildJobId,
        previewUrl: null,
        previewBuildJobId: null,
        lastEditedAt: new Date(),
      })
      .where(eq(projects.id, projectId))

    await db
      .update(buildJobs)
      .set({
        environment: "production",
        publishedAt: new Date(),
      })
      .where(eq(buildJobs.id, buildJobId))

    return { ok: true, productionUrl }
  } catch (err) {
    if (err instanceof WorkspaceError) throw err
    const msg =
      err instanceof McpToolError
        ? err.message
        : err instanceof Error
          ? err.message
          : "Deployment failed"
    throw new WorkspaceError("SERVER", `Failed to publish version: ${msg}`)
  }
}
