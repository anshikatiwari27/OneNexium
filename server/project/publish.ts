import { and, eq } from "drizzle-orm"

import { getDb } from "@/server/db/client"
import { buildJobs, projectSettings, projects } from "@/server/db/schema"
import { callToolByName, McpToolError } from "@/server/ai/mcp-client"
import { mintMcpToken } from "@/server/ai/mcp-token"
import { WorkspaceError } from "@/server/workspace/errors"

import { requireProjectWriteAccess } from "./access"

export async function publishProject(
  userId: string,
  projectId: string,
): Promise<{ ok: boolean; productionUrl: string }> {
  const { project } = await requireProjectWriteAccess(userId, projectId)
  const db = getDb()

  if (!project.previewBuildJobId) {
    throw new WorkspaceError(
      "BAD_REQUEST",
      "No preview build available to publish.",
    )
  }

  const rows = await db
    .select()
    .from(buildJobs)
    .where(
      and(
        eq(buildJobs.id, project.previewBuildJobId),
        eq(buildJobs.projectId, projectId),
      ),
    )
    .limit(1)
  const build = rows[0]

  if (!build) {
    throw new WorkspaceError("NOT_FOUND", "Preview build not found.")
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
      "Preview build has no deployable image.",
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
      "Project settings changed after the latest preview build. Run a new AI build before publishing so analytics/SEO/indexing updates are included.",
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
        result.message ?? "Promotion to production failed.",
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
        liveBuildJobId: project.previewBuildJobId,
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
      .where(eq(buildJobs.id, build.id))

    return { ok: true, productionUrl }
  } catch (err) {
    if (err instanceof WorkspaceError) throw err
    const msg =
      err instanceof McpToolError
        ? err.message
        : err instanceof Error
          ? err.message
          : "Promotion failed"
    throw new WorkspaceError("SERVER", `Failed to publish: ${msg}`)
  }
}
