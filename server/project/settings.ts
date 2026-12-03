import { eq } from "drizzle-orm"

import { callToolByName } from "@/server/ai/mcp-client"
import { mintMcpToken } from "@/server/ai/mcp-token"
import { getDb } from "@/server/db/client"
import { projects, projectSettings } from "@/server/db/schema"
import { WorkspaceError } from "@/server/workspace/errors"

import {
  requireProjectAccess,
  requireProjectOwner,
  requireProjectWriteAccess,
} from "./access"

export type AppVisibility = "public" | "private" | "unlisted"

export type ProjectSettingsDTO = {
  projectId: string
  name: string
  description: string
  appVisibility: AppVisibility
  seoTitle: string | null
  seoDescription: string | null
  ogImageKey: string | null
  analyticsId: string | null
  allowIndexing: boolean
  updatedAt: number
}

function toEpoch(v: Date | string | number | null | undefined): number {
  if (!v) return 0
  if (v instanceof Date) return v.getTime()
  if (typeof v === "number") return v
  return new Date(v).getTime()
}

function normalizeVisibility(v: string | null | undefined): AppVisibility {
  if (v === "public" || v === "unlisted") return v
  return "private"
}

/**
 * Supported analytics identifiers:
 * - GA4 measurement id: G-XXXXXXXXXX (alphanumeric suffix)
 * - Plausible domain: example.com (optionally with subdomains)
 */
function normalizeAndValidateAnalyticsId(
  value: string | null | undefined,
): string | null {
  if (value === undefined || value === null) return null
  const trimmed = value.trim()
  if (!trimmed) return null

  const ga4Pattern = /^G-[A-Z0-9]+$/i
  const domainPattern =
    /^(?=.{1,253}$)(?!-)[a-z0-9-]+(\.[a-z0-9-]+)+$/i

  if (ga4Pattern.test(trimmed)) {
    // Canonicalize GA4 IDs so downstream checks that look for `G-` remain reliable.
    return trimmed.toUpperCase()
  }
  if (domainPattern.test(trimmed)) {
    // Domains are case-insensitive; store lowercase for deterministic behavior.
    return trimmed.toLowerCase()
  }

  throw new WorkspaceError(
    "BAD_REQUEST",
    "Analytics ID must be a GA4 id (G-XXXXXXXXXX) or a domain (example.com).",
  )
}

export async function getProjectSettings(
  userId: string,
  projectId: string,
): Promise<ProjectSettingsDTO> {
  const { project } = await requireProjectAccess(userId, projectId)
  const db = getDb()
  const rows = await db
    .select()
    .from(projectSettings)
    .where(eq(projectSettings.projectId, projectId))
    .limit(1)
  const row = rows[0]

  return {
    projectId,
    name: project.name,
    description: row?.description ?? project.description ?? "",
    appVisibility: row
      ? normalizeVisibility(row.appVisibility)
      : project.visibility === "public"
        ? "public"
        : "private",
    seoTitle: row?.seoTitle ?? null,
    seoDescription: row?.seoDescription ?? null,
    ogImageKey: row?.ogImageKey ?? null,
    analyticsId: row?.analyticsId ?? null,
    allowIndexing: row?.allowIndexing ?? true,
    updatedAt: row ? toEpoch(row.updatedAt) : 0,
  }
}

export async function updateProjectSettings(
  userId: string,
  projectId: string,
  input: {
    name?: string | undefined
    description?: string | undefined
    appVisibility?: AppVisibility | undefined
    seoTitle?: string | null | undefined
    seoDescription?: string | null | undefined
    ogImageKey?: string | null | undefined
    analyticsId?: string | null | undefined
    allowIndexing?: boolean | undefined
  },
): Promise<ProjectSettingsDTO> {
  await requireProjectWriteAccess(userId, projectId)
  const db = getDb()

  if (input.name !== undefined) {
    const name = input.name.trim()
    if (name.length < 1 || name.length > 120) {
      throw new WorkspaceError("BAD_REQUEST", "Project name must be 1-120 characters.")
    }
    await db
      .update(projects)
      .set({ name, lastEditedAt: new Date() })
      .where(eq(projects.id, projectId))
  }

  if (input.appVisibility === "public" || input.appVisibility === "private") {
    await db
      .update(projects)
      .set({ visibility: input.appVisibility, lastEditedAt: new Date() })
      .where(eq(projects.id, projectId))
  }

  const settingsPatch: Partial<typeof projectSettings.$inferInsert> = {}
  if (input.description !== undefined) settingsPatch.description = input.description
  if (input.appVisibility !== undefined)
    settingsPatch.appVisibility = input.appVisibility
  if (input.seoTitle !== undefined) settingsPatch.seoTitle = input.seoTitle
  if (input.seoDescription !== undefined)
    settingsPatch.seoDescription = input.seoDescription
  if (input.ogImageKey !== undefined) settingsPatch.ogImageKey = input.ogImageKey
  if (input.analyticsId !== undefined) {
    settingsPatch.analyticsId = normalizeAndValidateAnalyticsId(input.analyticsId)
  }
  if (input.allowIndexing !== undefined)
    settingsPatch.allowIndexing = input.allowIndexing

  if (Object.keys(settingsPatch).length > 0) {
    settingsPatch.updatedAt = new Date()
    await db
      .insert(projectSettings)
      .values({
        projectId,
        ...settingsPatch,
      })
      .onConflictDoUpdate({
        target: projectSettings.projectId,
        set: { ...settingsPatch, updatedAt: new Date() },
      })
  }

  return getProjectSettings(userId, projectId)
}

export async function archiveProject(
  userId: string,
  projectId: string,
): Promise<void> {
  await requireProjectOwner(userId, projectId)
  const db = getDb()
  await db
    .update(projects)
    .set({ status: "archived", lastEditedAt: new Date() })
    .where(eq(projects.id, projectId))

  try {
    const token = await mintMcpToken({ userId, projectId, ttlSeconds: 60 })
    await callToolByName("teardown_site", { project_id: projectId }, { token, timeoutMs: 30_000 })
  } catch {
    // Best-effort: archiving succeeds even if AWS cleanup fails
  }
}

export async function restoreProject(
  userId: string,
  projectId: string,
): Promise<void> {
  await requireProjectOwner(userId, projectId)
  const db = getDb()
  await db
    .update(projects)
    .set({ status: "active", lastEditedAt: new Date() })
    .where(eq(projects.id, projectId))
}
