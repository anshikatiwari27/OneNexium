import { and, asc, count, eq, ilike, or, sql } from "drizzle-orm"

import { getDb } from "@/server/db/client"
import { workspaceTemplates } from "@/server/db/schema"
import { templatePreviewImageUrl } from "@/shared/lib/template-preview-url"

export type TemplateCatalogItem = {
  id: string
  slug: string
  title: string
  description: string
  category: string
  prompt: string
  detailedPrompt: string
  image: string
  tags: string[]
}

type TemplateCursorPayload = { o: number }

function encodeOffsetCursor(offset: number): string {
  const payload: TemplateCursorPayload = { o: offset }
  return Buffer.from(JSON.stringify(payload), "utf8").toString("base64url")
}

function parseOffsetCursor(raw: string | null | undefined): number {
  if (!raw?.trim()) return 0
  try {
    const json = Buffer.from(raw, "base64url").toString("utf8")
    const parsed = JSON.parse(json) as unknown
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      "o" in parsed &&
      typeof (parsed as TemplateCursorPayload).o === "number" &&
      Number.isFinite((parsed as TemplateCursorPayload).o) &&
      (parsed as TemplateCursorPayload).o >= 0
    ) {
      return Math.floor((parsed as TemplateCursorPayload).o)
    }
  } catch {
    /* invalid */
  }
  return 0
}

const MIN_PAGE = 1
const DEFAULT_PAGE = 18
const MAX_PAGE = 60

function clampTemplatePageSize(n: number | undefined): number {
  if (n === undefined || Number.isNaN(n)) return DEFAULT_PAGE
  return Math.min(MAX_PAGE, Math.max(MIN_PAGE, Math.floor(n)))
}

function normalizeTemplateSearch(raw: string | undefined): string {
  return raw?.trim().toLowerCase().slice(0, 200) ?? ""
}

/** Strip LIKE metacharacters from user search (we use `ilike` with `%…%`). */
function sanitizeSearchForLike(q: string): string {
  return q.replace(/[%_\\]/g, "")
}

function rowToCatalogItem(row: typeof workspaceTemplates.$inferSelect): TemplateCatalogItem {
  const tags = Array.isArray(row.tags) ? row.tags : []
  const detailed = (row.detailedPrompt?.trim() || row.prompt).trim()
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    description: row.description,
    category: row.category,
    prompt: row.prompt,
    detailedPrompt: detailed,
    image: templatePreviewImageUrl(row.previewAssetKey),
    tags,
  }
}

const TEMPLATE_ID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

function catalogWhere(category: string | undefined, search: string | undefined) {
  const conditions = [eq(workspaceTemplates.isPublished, true)]
  const cat = category?.trim() || "all"
  if (cat !== "all") {
    conditions.push(eq(workspaceTemplates.category, cat))
  }
  const q = sanitizeSearchForLike(normalizeTemplateSearch(search))
  if (q) {
    const pattern = `%${q}%`
    conditions.push(
      or(
        ilike(workspaceTemplates.title, pattern),
        ilike(workspaceTemplates.description, pattern),
        ilike(workspaceTemplates.prompt, pattern),
        ilike(workspaceTemplates.detailedPrompt, pattern),
        sql`lower(cast(${workspaceTemplates.tags} as text)) like ${pattern}`,
      )!,
    )
  }
  return and(...conditions)
}

export type TemplateCatalogQuery = {
  cursor?: string | null
  limit?: number
  category?: string
  search?: string
}

export type TemplateCatalogPage = {
  items: TemplateCatalogItem[]
  nextCursor: string | null
}

/**
 * Paginated template catalog from `workspace_templates` (offset cursor matches prior client).
 */
export async function listTemplateCatalogPage(
  opts?: TemplateCatalogQuery,
): Promise<TemplateCatalogPage> {
  const db = getDb()
  const limit = clampTemplatePageSize(opts?.limit)
  const offset = parseOffsetCursor(opts?.cursor ?? null)
  const where = catalogWhere(opts?.category, opts?.search)

  const rows = await db
    .select()
    .from(workspaceTemplates)
    .where(where)
    .orderBy(asc(workspaceTemplates.sortOrder), asc(workspaceTemplates.id))
    .offset(offset)
    .limit(limit + 1)

  const hasMore = rows.length > limit
  const batch = hasMore ? rows.slice(0, limit) : rows
  const nextOffset = offset + batch.length
  const nextCursor =
    hasMore && batch.length > 0 ? encodeOffsetCursor(nextOffset) : null

  return {
    items: batch.map(rowToCatalogItem),
    nextCursor,
  }
}

export async function templateCatalogSize(
  category?: string,
  search?: string,
): Promise<number> {
  const db = getDb()
  const where = catalogWhere(category, search)
  const [row] = await db.select({ n: count() }).from(workspaceTemplates).where(where)
  return Number(row?.n ?? 0)
}

export async function getPublishedTemplateDetailBySlug(
  slug: string,
): Promise<TemplateCatalogItem | null> {
  const raw = slug?.trim()
  if (!raw) return null
  const db = getDb()
  const [row] = await db
    .select()
    .from(workspaceTemplates)
    .where(
      and(eq(workspaceTemplates.slug, raw), eq(workspaceTemplates.isPublished, true)),
    )
    .limit(1)
  return row ? rowToCatalogItem(row) : null
}

/**
 * Prompt text used when starting the builder from a template (`detailed_prompt` preferred).
 */
export async function resolveWorkspaceTemplatePromptForCreate(
  templateId: string,
): Promise<{ prompt: string; title: string } | null> {
  const id = templateId?.trim()
  if (!id || !TEMPLATE_ID_RE.test(id)) return null
  const db = getDb()
  const [row] = await db
    .select({
      prompt: workspaceTemplates.prompt,
      detailedPrompt: workspaceTemplates.detailedPrompt,
      title: workspaceTemplates.title,
    })
    .from(workspaceTemplates)
    .where(
      and(eq(workspaceTemplates.id, id), eq(workspaceTemplates.isPublished, true)),
    )
    .limit(1)
  if (!row) return null
  const full = (row.detailedPrompt?.trim() || row.prompt?.trim() || "").trim()
  if (!full) return null
  return { prompt: full, title: row.title }
}
