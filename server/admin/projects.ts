import { count, desc, eq, ilike, or } from "drizzle-orm"

import { getDb } from "@/server/db/client"
import {
  projects,
  users,
  workspaceTemplates,
  workspaces,
} from "@/server/db/schema"

import { UUID_RE } from "@/server/admin/ids"

import { escapeLikeUserInput } from "./like-escape"
import {
  type PaginatedResult,
  parsePagination,
  toPaginatedResult,
} from "./types"

export type AdminProjectRow = {
  id: string
  userId: string
  ownerEmail: string
  name: string
  status: string
  subdomain: string | null
  tenantId: string | null
  productionUrl: string | null
  previewUrl: string | null
  workspaceId: string | null
  createdAt: Date
}

function buildProjectSearchWhere(q: string | undefined) {
  const trimmed = q?.trim()
  if (!trimmed) return undefined
  if (UUID_RE.test(trimmed)) {
    return or(eq(projects.id, trimmed), eq(projects.userId, trimmed))
  }
  const pattern = `%${escapeLikeUserInput(trimmed)}%`
  return or(
    ilike(projects.name, pattern),
    ilike(projects.subdomain, pattern),
    ilike(projects.tenantId, pattern),
    ilike(projects.productionUrl, pattern),
  )
}

export async function listProjectsForAdmin(opts: {
  q?: string | null
  page?: string | null
  pageSize?: string | null
}): Promise<PaginatedResult<AdminProjectRow>> {
  const { page, pageSize } = parsePagination(opts.page, opts.pageSize)
  const offset = (page - 1) * pageSize
  const db = getDb()
  const baseWhere = buildProjectSearchWhere(opts.q ?? undefined)

  const [countRow] = await db
    .select({ c: count() })
    .from(projects)
    .where(baseWhere)
  const total = Number(countRow?.c ?? 0)

  const rows = await db
    .select({
      id: projects.id,
      userId: projects.userId,
      ownerEmail: users.email,
      name: projects.name,
      status: projects.status,
      subdomain: projects.subdomain,
      tenantId: projects.tenantId,
      productionUrl: projects.productionUrl,
      previewUrl: projects.previewUrl,
      workspaceId: projects.workspaceId,
      createdAt: projects.createdAt,
    })
    .from(projects)
    .innerJoin(users, eq(projects.userId, users.id))
    .where(baseWhere)
    .orderBy(desc(projects.createdAt))
    .limit(pageSize)
    .offset(offset)

  return toPaginatedResult(rows, total, page, pageSize)
}

/**
 * Full project row for super-admin detail (owner + optional workspace / template labels).
 */
export type AdminProjectDetail = {
  id: string
  userId: string
  ownerEmail: string
  ownerName: string | null
  workspaceId: string | null
  workspaceName: string | null
  templateId: string | null
  templateTitle: string | null
  tenantId: string | null
  subdomain: string | null
  productionUrl: string | null
  name: string
  description: string
  prompt: string
  status: string
  visibility: string
  lastEditedAt: Date
  createdAt: Date
}

export async function getProjectDetailForAdmin(
  projectId: string,
): Promise<AdminProjectDetail | null> {
  if (!UUID_RE.test(projectId)) return null
  const db = getDb()
  const [row] = await db
    .select({
      id: projects.id,
      userId: projects.userId,
      ownerEmail: users.email,
      ownerName: users.name,
      workspaceId: projects.workspaceId,
      workspaceName: workspaces.name,
      templateId: projects.templateId,
      templateTitle: workspaceTemplates.title,
      tenantId: projects.tenantId,
      subdomain: projects.subdomain,
      productionUrl: projects.productionUrl,
      name: projects.name,
      description: projects.description,
      prompt: projects.prompt,
      status: projects.status,
      visibility: projects.visibility,
      lastEditedAt: projects.lastEditedAt,
      createdAt: projects.createdAt,
    })
    .from(projects)
    .innerJoin(users, eq(projects.userId, users.id))
    .leftJoin(workspaces, eq(projects.workspaceId, workspaces.id))
    .leftJoin(
      workspaceTemplates,
      eq(projects.templateId, workspaceTemplates.id),
    )
    .where(eq(projects.id, projectId))
    .limit(1)

  if (!row) return null
  return {
    id: row.id,
    userId: row.userId,
    ownerEmail: row.ownerEmail,
    ownerName: row.ownerName,
    workspaceId: row.workspaceId,
    workspaceName: row.workspaceName,
    templateId: row.templateId,
    templateTitle: row.templateTitle,
    tenantId: row.tenantId,
    subdomain: row.subdomain,
    productionUrl: row.productionUrl,
    name: row.name,
    description: row.description,
    prompt: row.prompt,
    status: row.status,
    visibility: row.visibility,
    lastEditedAt: row.lastEditedAt,
    createdAt: row.createdAt,
  }
}
