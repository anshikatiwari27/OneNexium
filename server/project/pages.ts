import { and, asc, eq } from "drizzle-orm"

import { getDb } from "@/server/db/client"
import { projectPages } from "@/server/db/schema"
import { WorkspaceError } from "@/server/workspace/errors"

import {
  requireProjectAccess,
  requireProjectWriteAccess,
} from "./access"

export type ProjectPageDTO = {
  id: string
  route: string
  componentName: string
  title: string
  isPublished: boolean
  seoMeta: {
    title?: string
    description?: string
    ogImageKey?: string
    allowIndexing?: boolean
  } | null
  lastGeneratedAt: number
  updatedAt: number
}

function toEpoch(value: Date | string | number | null | undefined): number {
  if (!value) return 0
  if (value instanceof Date) return value.getTime()
  if (typeof value === "number") return value
  return new Date(value).getTime()
}

function titleFromRoute(route: string): string {
  const trimmed = route.replace(/^\/+/, "")
  if (!trimmed) return "Home"
  return trimmed
    .split("/")
    .map((part) => part.replace(/\[|\]/g, ""))
    .filter(Boolean)
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
    .join(" / ")
}

export async function listProjectPages(
  userId: string,
  projectId: string,
): Promise<ProjectPageDTO[]> {
  await requireProjectAccess(userId, projectId)
  const db = getDb()

  const rows = await db
    .select()
    .from(projectPages)
    .where(eq(projectPages.projectId, projectId))
    .orderBy(asc(projectPages.route))

  return rows.map((r) => ({
    id: r.id,
    route: r.route,
    componentName: r.componentName,
    title: r.title?.trim() || titleFromRoute(r.route),
    isPublished: r.isPublished,
    seoMeta: r.seoMeta ?? null,
    lastGeneratedAt: toEpoch(r.lastGeneratedAt),
    updatedAt: toEpoch(r.updatedAt),
  }))
}

function normalizeRoute(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed) {
    throw new WorkspaceError("BAD_REQUEST", "Route is required")
  }
  const withSlash = trimmed.startsWith("/") ? trimmed : `/${trimmed}`
  if (withSlash.length > 200) {
    throw new WorkspaceError("BAD_REQUEST", "Route is too long")
  }
  if (!/^\/[a-zA-Z0-9/_\[\]\-.]*$/.test(withSlash)) {
    throw new WorkspaceError(
      "BAD_REQUEST",
      "Route may only contain letters, numbers, dashes, slashes, or [param] segments.",
    )
  }
  return withSlash
}

function componentFromRoute(route: string): string {
  const trimmed = route.replace(/^\/+/, "")
  if (!trimmed) return "HomePage"
  const parts = trimmed.split("/").filter(Boolean)
  const pascal = parts
    .map((part) => part.replace(/\[|\]/g, ""))
    .filter(Boolean)
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
    .join("")
  return `${pascal || "Home"}Page`
}

export async function createProjectPage(
  userId: string,
  projectId: string,
  input: { route: string; title?: string | null; componentName?: string | null },
): Promise<ProjectPageDTO> {
  await requireProjectWriteAccess(userId, projectId)
  const db = getDb()
  const route = normalizeRoute(input.route)

  const existing = await db
    .select({ id: projectPages.id })
    .from(projectPages)
    .where(and(eq(projectPages.projectId, projectId), eq(projectPages.route, route)))
    .limit(1)
  if (existing[0]) {
    throw new WorkspaceError("CONFLICT", "A page with this route already exists.")
  }

  const componentName =
    input.componentName?.trim() || componentFromRoute(route)
  const title = input.title?.trim() || titleFromRoute(route)

  const [row] = await db
    .insert(projectPages)
    .values({
      projectId,
      route,
      componentName,
      title,
      isPublished: true,
    })
    .returning()

  if (!row) {
    throw new WorkspaceError("SERVER", "Failed to create page")
  }

  return {
    id: row.id,
    route: row.route,
    componentName: row.componentName,
    title: row.title?.trim() || titleFromRoute(row.route),
    isPublished: row.isPublished,
    seoMeta: row.seoMeta ?? null,
    lastGeneratedAt: toEpoch(row.lastGeneratedAt),
    updatedAt: toEpoch(row.updatedAt),
  }
}

export async function updateProjectPage(
  userId: string,
  projectId: string,
  pageId: string,
  input: {
    route?: string | undefined
    title?: string | null | undefined
    isPublished?: boolean | undefined
    seoMeta?: ProjectPageDTO["seoMeta"] | undefined
  },
): Promise<ProjectPageDTO> {
  await requireProjectWriteAccess(userId, projectId)
  const db = getDb()

  const rows = await db
    .select()
    .from(projectPages)
    .where(and(eq(projectPages.id, pageId), eq(projectPages.projectId, projectId)))
    .limit(1)
  const existing = rows[0]
  if (!existing) {
    throw new WorkspaceError("NOT_FOUND", "Page not found")
  }

  const patch: Partial<typeof projectPages.$inferInsert> = {}
  if (typeof input.route === "string") {
    const nextRoute = normalizeRoute(input.route)
    if (nextRoute !== existing.route) {
      const clash = await db
        .select({ id: projectPages.id })
        .from(projectPages)
        .where(
          and(
            eq(projectPages.projectId, projectId),
            eq(projectPages.route, nextRoute),
          ),
        )
        .limit(1)
      if (clash[0]) {
        throw new WorkspaceError(
          "CONFLICT",
          "Another page already uses that route.",
        )
      }
      patch.route = nextRoute
    }
  }
  if (typeof input.title === "string") patch.title = input.title.trim() || null
  if (typeof input.isPublished === "boolean") patch.isPublished = input.isPublished
  if (input.seoMeta !== undefined) patch.seoMeta = input.seoMeta

  if (Object.keys(patch).length === 0) {
    return {
      id: existing.id,
      route: existing.route,
      componentName: existing.componentName,
      title: existing.title?.trim() || titleFromRoute(existing.route),
      isPublished: existing.isPublished,
      seoMeta: existing.seoMeta ?? null,
      lastGeneratedAt: toEpoch(existing.lastGeneratedAt),
      updatedAt: toEpoch(existing.updatedAt),
    }
  }

  patch.updatedAt = new Date()

  const [updated] = await db
    .update(projectPages)
    .set(patch)
    .where(and(eq(projectPages.id, pageId), eq(projectPages.projectId, projectId)))
    .returning()

  if (!updated) {
    throw new WorkspaceError("SERVER", "Failed to update page")
  }

  return {
    id: updated.id,
    route: updated.route,
    componentName: updated.componentName,
    title: updated.title?.trim() || titleFromRoute(updated.route),
    isPublished: updated.isPublished,
    seoMeta: updated.seoMeta ?? null,
    lastGeneratedAt: toEpoch(updated.lastGeneratedAt),
    updatedAt: toEpoch(updated.updatedAt),
  }
}

export async function deleteProjectPage(
  userId: string,
  projectId: string,
  pageId: string,
): Promise<void> {
  await requireProjectWriteAccess(userId, projectId)
  const db = getDb()

  const rows = await db
    .select({ id: projectPages.id, route: projectPages.route })
    .from(projectPages)
    .where(and(eq(projectPages.id, pageId), eq(projectPages.projectId, projectId)))
    .limit(1)
  const existing = rows[0]
  if (!existing) {
    throw new WorkspaceError("NOT_FOUND", "Page not found")
  }
  if (existing.route === "/") {
    throw new WorkspaceError(
      "BAD_REQUEST",
      "The home page cannot be deleted.",
    )
  }
  await db
    .delete(projectPages)
    .where(and(eq(projectPages.id, pageId), eq(projectPages.projectId, projectId)))
}
