import { randomUUID } from "node:crypto"

import { and, asc, count, desc, eq, ilike, or } from "drizzle-orm"

import { getDb } from "@/server/db/client"
import { careerPostings } from "@/server/db/schema"

import { escapeLikeUserInput } from "./like-escape"
import { UUID_RE } from "./ids"
import {
  type PaginatedResult,
  parsePagination,
  toPaginatedResult,
} from "./types"

export const ADMIN_CAREER_STATUSES = ["draft", "published"] as const
export type AdminCareerPostingStatus = (typeof ADMIN_CAREER_STATUSES)[number]

export type AdminCareerListRow = {
  id: string
  slug: string
  title: string
  department: string
  location: string
  type: string
  status: string
  publishedAt: Date
  updatedAt: Date
}

export type AdminCareerPostingDetail = {
  id: string
  slug: string
  title: string
  department: string
  location: string
  type: string
  experience: string
  salaryRange: string | null
  description: string
  contentHtml: string
  applyUrl: string | null
  formTemplateId: string | null
  status: string
  publishedAt: Date
  createdAt: Date
  updatedAt: Date
}

export type AdminCareerListStatusFilter = "all" | AdminCareerPostingStatus

function normalizeSlug(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[\s_]+/g, "-")
    .replace(/[^a-z0-9-]/g, "")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
}

function buildCareerSearchWhere(q: string | undefined) {
  const trimmed = q?.trim()
  if (!trimmed) return undefined
  const pattern = `%${escapeLikeUserInput(trimmed)}%`
  return or(
    ilike(careerPostings.slug, pattern),
    ilike(careerPostings.title, pattern),
    ilike(careerPostings.department, pattern),
    ilike(careerPostings.location, pattern),
    ilike(careerPostings.description, pattern),
  )
}

function statusWhere(filter: AdminCareerListStatusFilter) {
  if (filter === "all") return undefined
  return eq(careerPostings.status, filter)
}

export function parseAdminCareerListStatus(
  raw: string | null | undefined,
): AdminCareerListStatusFilter {
  if (raw === "draft" || raw === "published") return raw
  return "all"
}

export async function listCareerPostingsForAdmin(opts: {
  q?: string | null
  page?: string | null
  pageSize?: string | null
  status?: AdminCareerListStatusFilter
}): Promise<PaginatedResult<AdminCareerListRow>> {
  const { page, pageSize } = parsePagination(opts.page, opts.pageSize)
  const offset = (page - 1) * pageSize
  const db = getDb()
  const search = buildCareerSearchWhere(opts.q ?? undefined)
  const st = statusWhere(opts.status ?? "all")
  const combined =
    search && st ? and(search, st) : search ?? st ?? undefined

  const [countRow] = await db
    .select({ c: count() })
    .from(careerPostings)
    .where(combined)

  const total = Number(countRow?.c ?? 0)

  const rows = await db
    .select({
      id: careerPostings.id,
      slug: careerPostings.slug,
      title: careerPostings.title,
      department: careerPostings.department,
      location: careerPostings.location,
      type: careerPostings.type,
      status: careerPostings.status,
      publishedAt: careerPostings.publishedAt,
      updatedAt: careerPostings.updatedAt,
    })
    .from(careerPostings)
    .where(combined)
    .orderBy(desc(careerPostings.publishedAt), asc(careerPostings.title))
    .limit(pageSize)
    .offset(offset)

  return toPaginatedResult(rows, total, page, pageSize)
}

export async function getCareerPostingDetailForAdmin(
  postingId: string,
): Promise<AdminCareerPostingDetail | null> {
  if (!UUID_RE.test(postingId)) return null
  const db = getDb()
  const [row] = await db
    .select()
    .from(careerPostings)
    .where(eq(careerPostings.id, postingId))
    .limit(1)
  if (!row) return null

  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    department: row.department,
    location: row.location,
    type: row.type,
    experience: row.experience,
    salaryRange: row.salaryRange,
    description: row.description,
    contentHtml: row.contentHtml,
    applyUrl: row.applyUrl,
    formTemplateId: row.formTemplateId,
    status: row.status,
    publishedAt: row.publishedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }
}

export type UpsertCareerPostingInput = {
  slug: string
  title: string
  department: string
  location: string
  type: string
  experience: string
  salaryRange: string | null
  description: string
  contentHtml: string
  applyUrl: string | null
  formTemplateId: string | null
  status: AdminCareerPostingStatus
  publishedAt: Date
}

export async function createCareerPostingForAdmin(
  input: UpsertCareerPostingInput,
): Promise<
  { ok: true; id: string; slug: string } | { ok: false; message: string }
> {
  const slug = normalizeSlug(input.slug)
  if (!slug || slug.length < 2) {
    return {
      ok: false,
      message: "Slug must be at least 2 characters (letters, numbers, hyphens).",
    }
  }

  if (!ADMIN_CAREER_STATUSES.includes(input.status)) {
    return { ok: false, message: "Invalid status." }
  }

  const db = getDb()
  const [dup] = await db
    .select({ id: careerPostings.id })
    .from(careerPostings)
    .where(eq(careerPostings.slug, slug))
    .limit(1)

  if (dup) {
    return { ok: false, message: `Slug "${slug}" is already in use.` }
  }

  const id = randomUUID()

  try {
    await db.insert(careerPostings).values({
      id,
      slug,
      title: input.title.trim(),
      department: input.department.trim(),
      location: input.location.trim(),
      type: input.type.trim(),
      experience: input.experience.trim(),
      salaryRange: input.salaryRange,
      description: input.description.trim(),
      contentHtml: input.contentHtml,
      applyUrl: input.applyUrl,
      formTemplateId: input.formTemplateId,
      status: input.status,
      publishedAt: input.publishedAt,
    })
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Insert failed"
    return { ok: false, message: msg }
  }

  return { ok: true, id, slug }
}

export async function updateCareerPostingForAdmin(
  postingId: string,
  input: UpsertCareerPostingInput,
): Promise<
  | { ok: true; previousSlug: string; slug: string }
  | { ok: false; message: string }
> {
  if (!UUID_RE.test(postingId)) {
    return { ok: false, message: "Invalid posting id" }
  }

  const slug = normalizeSlug(input.slug)
  if (!slug || slug.length < 2) {
    return {
      ok: false,
      message: "Slug must be at least 2 characters (letters, numbers, hyphens).",
    }
  }

  if (!ADMIN_CAREER_STATUSES.includes(input.status)) {
    return { ok: false, message: "Invalid status." }
  }

  const db = getDb()
  const [existing] = await db
    .select({ id: careerPostings.id, slug: careerPostings.slug })
    .from(careerPostings)
    .where(eq(careerPostings.id, postingId))
    .limit(1)

  if (!existing) {
    return { ok: false, message: "Posting not found" }
  }

  const previousSlug = existing.slug

  const [slugOwner] = await db
    .select({ id: careerPostings.id })
    .from(careerPostings)
    .where(eq(careerPostings.slug, slug))
    .limit(1)

  if (slugOwner && slugOwner.id !== postingId) {
    return { ok: false, message: `Slug "${slug}" is already in use.` }
  }

  try {
    await db
      .update(careerPostings)
      .set({
        slug,
        title: input.title.trim(),
        department: input.department.trim(),
        location: input.location.trim(),
        type: input.type.trim(),
        experience: input.experience.trim(),
        salaryRange: input.salaryRange,
        description: input.description.trim(),
        contentHtml: input.contentHtml,
        applyUrl: input.applyUrl,
        formTemplateId: input.formTemplateId,
        status: input.status,
        publishedAt: input.publishedAt,
        updatedAt: new Date(),
      })
      .where(eq(careerPostings.id, postingId))
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Update failed"
    return { ok: false, message: msg }
  }

  return { ok: true, previousSlug, slug }
}

export async function deleteCareerPostingForAdmin(
  postingId: string,
): Promise<{ ok: true; slug: string } | { ok: false; message: string }> {
  if (!UUID_RE.test(postingId)) {
    return { ok: false, message: "Invalid posting id" }
  }

  const db = getDb()
  const [existing] = await db
    .select({ id: careerPostings.id, slug: careerPostings.slug })
    .from(careerPostings)
    .where(eq(careerPostings.id, postingId))
    .limit(1)

  if (!existing) {
    return { ok: false, message: "Posting not found" }
  }

  try {
    await db.delete(careerPostings).where(eq(careerPostings.id, postingId))
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Delete failed"
    return { ok: false, message: msg }
  }

  return { ok: true, slug: existing.slug }
}
