import { randomUUID } from "node:crypto"

import { asc, count, eq, ilike, or } from "drizzle-orm"

import { getDb } from "@/server/db/client"
import { workspaceTemplates } from "@/server/db/schema"

import { escapeLikeUserInput } from "./like-escape"
import { UUID_RE } from "./ids"
import {
  type PaginatedResult,
  parsePagination,
  toPaginatedResult,
} from "./types"

export type AdminTemplateRow = {
  id: string
  slug: string
  title: string
  description: string
  category: string
  previewAssetKey: string
  sortOrder: number
  isPublished: boolean
  createdAt: Date
}

function buildTemplateSearchWhere(q: string | undefined) {
  const trimmed = q?.trim()
  if (!trimmed) return undefined
  const pattern = `%${escapeLikeUserInput(trimmed)}%`
  return or(
    ilike(workspaceTemplates.slug, pattern),
    ilike(workspaceTemplates.title, pattern),
    ilike(workspaceTemplates.category, pattern),
    ilike(workspaceTemplates.description, pattern),
  )
}

export async function listWorkspaceTemplatesForAdmin(opts: {
  q?: string | null
  page?: string | null
  pageSize?: string | null
}): Promise<PaginatedResult<AdminTemplateRow>> {
  const { page, pageSize } = parsePagination(opts.page, opts.pageSize)
  const offset = (page - 1) * pageSize
  const db = getDb()
  const where = buildTemplateSearchWhere(opts.q ?? undefined)

  const [countRow] = await db
    .select({ c: count() })
    .from(workspaceTemplates)
    .where(where)

  const total = Number(countRow?.c ?? 0)

  const rows = await db
    .select({
      id: workspaceTemplates.id,
      slug: workspaceTemplates.slug,
      title: workspaceTemplates.title,
      description: workspaceTemplates.description,
      category: workspaceTemplates.category,
      previewAssetKey: workspaceTemplates.previewAssetKey,
      sortOrder: workspaceTemplates.sortOrder,
      isPublished: workspaceTemplates.isPublished,
      createdAt: workspaceTemplates.createdAt,
    })
    .from(workspaceTemplates)
    .where(where)
    .orderBy(asc(workspaceTemplates.sortOrder), asc(workspaceTemplates.title))
    .limit(pageSize)
    .offset(offset)

  return toPaginatedResult(rows, total, page, pageSize)
}

export type CreateWorkspaceTemplateForAdminInput = {
  slug: string
  title: string
  description: string
  category: string
  prompt: string
  detailedPrompt: string
  previewAssetKey: string
  tags: string[]
  sortOrder: number
  isPublished: boolean
}

function normalizeSlug(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[\s_]+/g, "-")
    .replace(/[^a-z0-9-]/g, "")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
}

export async function createWorkspaceTemplateForAdmin(
  input: CreateWorkspaceTemplateForAdminInput,
): Promise<{ ok: true; id: string } | { ok: false; message: string }> {
  const slug = normalizeSlug(input.slug)
  if (!slug || slug.length < 2) {
    return { ok: false, message: "Slug must be at least 2 characters (letters, numbers, hyphens)." }
  }

  const db = getDb()
  const [dup] = await db
    .select({ id: workspaceTemplates.id })
    .from(workspaceTemplates)
    .where(eq(workspaceTemplates.slug, slug))
    .limit(1)

  if (dup) {
    return { ok: false, message: `Slug "${slug}" is already in use.` }
  }

  const previewKey = input.previewAssetKey.trim() || slug
  const id = randomUUID()

  try {
    await db.insert(workspaceTemplates).values({
      id,
      slug,
      title: input.title.trim(),
      description: input.description.trim(),
      category: input.category.trim(),
      prompt: input.prompt.trim(),
      detailedPrompt: input.detailedPrompt.trim(),
      previewAssetKey: previewKey,
      tags: input.tags,
      sortOrder: input.sortOrder,
      isPublished: input.isPublished,
    })
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Insert failed"
    return { ok: false, message: msg }
  }

  return { ok: true, id }
}

export async function setTemplatePublishedForAdmin(
  id: string,
  isPublished: boolean,
): Promise<{ ok: true } | { ok: false; message: string }> {
  const db = getDb()
  const [existing] = await db
    .select({ id: workspaceTemplates.id })
    .from(workspaceTemplates)
    .where(eq(workspaceTemplates.id, id))
    .limit(1)
  if (!existing) {
    return { ok: false, message: "Template not found" }
  }
  await db
    .update(workspaceTemplates)
    .set({ isPublished, updatedAt: new Date() })
    .where(eq(workspaceTemplates.id, id))
  return { ok: true }
}

export type AdminTemplateDetail = {
  id: string
  slug: string
  title: string
  description: string
  category: string
  prompt: string
  detailedPrompt: string
  previewAssetKey: string
  tags: string[]
  sortOrder: number
  isPublished: boolean
  createdAt: Date
  updatedAt: Date
}

export async function getWorkspaceTemplateDetailForAdmin(
  templateId: string,
): Promise<AdminTemplateDetail | null> {
  if (!UUID_RE.test(templateId)) return null
  const db = getDb()
  const [row] = await db
    .select({
      id: workspaceTemplates.id,
      slug: workspaceTemplates.slug,
      title: workspaceTemplates.title,
      description: workspaceTemplates.description,
      category: workspaceTemplates.category,
      prompt: workspaceTemplates.prompt,
      detailedPrompt: workspaceTemplates.detailedPrompt,
      previewAssetKey: workspaceTemplates.previewAssetKey,
      tags: workspaceTemplates.tags,
      sortOrder: workspaceTemplates.sortOrder,
      isPublished: workspaceTemplates.isPublished,
      createdAt: workspaceTemplates.createdAt,
      updatedAt: workspaceTemplates.updatedAt,
    })
    .from(workspaceTemplates)
    .where(eq(workspaceTemplates.id, templateId))
    .limit(1)

  if (!row) return null
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    description: row.description,
    category: row.category,
    prompt: row.prompt,
    detailedPrompt: row.detailedPrompt,
    previewAssetKey: row.previewAssetKey,
    tags: row.tags,
    sortOrder: row.sortOrder,
    isPublished: row.isPublished,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }
}
