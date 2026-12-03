import { randomUUID } from "node:crypto"

import { and, count, desc, eq, ilike, or } from "drizzle-orm"

import { getDb } from "@/server/db/client"
import { formTemplates, type FormFieldDef } from "@/server/db/schema"

import { escapeLikeUserInput } from "./like-escape"
import { UUID_RE } from "./ids"
import {
  type PaginatedResult,
  parsePagination,
  toPaginatedResult,
} from "./types"

export const FORM_TEMPLATE_STATUSES = ["active", "archived"] as const
export type FormTemplateStatus = (typeof FORM_TEMPLATE_STATUSES)[number]

export type AdminFormTemplateListRow = {
  id: string
  name: string
  description: string
  fieldCount: number
  status: string
  createdAt: Date
  updatedAt: Date
}

export type AdminFormTemplateDetail = {
  id: string
  name: string
  description: string
  fields: FormFieldDef[]
  status: string
  createdAt: Date
  updatedAt: Date
}

export type AdminFormTemplateListStatusFilter = "all" | FormTemplateStatus

export function parseAdminFormTemplateListStatus(
  raw: string | null | undefined,
): AdminFormTemplateListStatusFilter {
  if (raw === "active" || raw === "archived") return raw
  return "all"
}

function buildSearchWhere(q: string | undefined) {
  const trimmed = q?.trim()
  if (!trimmed) return undefined
  const pattern = `%${escapeLikeUserInput(trimmed)}%`
  return or(
    ilike(formTemplates.name, pattern),
    ilike(formTemplates.description, pattern),
  )
}

function statusWhere(filter: AdminFormTemplateListStatusFilter) {
  if (filter === "all") return undefined
  return eq(formTemplates.status, filter)
}

export async function listFormTemplatesForAdmin(opts: {
  q?: string | null
  page?: string | null
  pageSize?: string | null
  status?: AdminFormTemplateListStatusFilter
}): Promise<PaginatedResult<AdminFormTemplateListRow>> {
  const { page, pageSize } = parsePagination(opts.page, opts.pageSize)
  const offset = (page - 1) * pageSize
  const db = getDb()
  const search = buildSearchWhere(opts.q ?? undefined)
  const st = statusWhere(opts.status ?? "all")
  const combined =
    search && st ? and(search, st) : search ?? st ?? undefined

  const [countRow] = await db
    .select({ c: count() })
    .from(formTemplates)
    .where(combined)

  const total = Number(countRow?.c ?? 0)

  const rows = await db
    .select()
    .from(formTemplates)
    .where(combined)
    .orderBy(desc(formTemplates.updatedAt))
    .limit(pageSize)
    .offset(offset)

  const items: AdminFormTemplateListRow[] = rows.map((r) => ({
    id: r.id,
    name: r.name,
    description: r.description,
    fieldCount: Array.isArray(r.fields) ? r.fields.length : 0,
    status: r.status,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  }))

  return toPaginatedResult(items, total, page, pageSize)
}

export async function getFormTemplateDetailForAdmin(
  templateId: string,
): Promise<AdminFormTemplateDetail | null> {
  if (!UUID_RE.test(templateId)) return null
  const db = getDb()
  const [row] = await db
    .select()
    .from(formTemplates)
    .where(eq(formTemplates.id, templateId))
    .limit(1)
  if (!row) return null

  return {
    id: row.id,
    name: row.name,
    description: row.description,
    fields: Array.isArray(row.fields) ? row.fields : [],
    status: row.status,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }
}

export type UpsertFormTemplateInput = {
  name: string
  description: string
  fields: FormFieldDef[]
  status: FormTemplateStatus
}

export async function createFormTemplateForAdmin(
  input: UpsertFormTemplateInput,
): Promise<
  { ok: true; id: string } | { ok: false; message: string }
> {
  if (!input.name.trim()) {
    return { ok: false, message: "Name is required." }
  }
  if (!input.fields.length) {
    return { ok: false, message: "At least one field is required." }
  }
  if (!FORM_TEMPLATE_STATUSES.includes(input.status)) {
    return { ok: false, message: "Invalid status." }
  }

  const db = getDb()
  const id = randomUUID()

  try {
    await db.insert(formTemplates).values({
      id,
      name: input.name.trim(),
      description: input.description.trim(),
      fields: input.fields,
      status: input.status,
    })
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Insert failed"
    return { ok: false, message: msg }
  }

  return { ok: true, id }
}

export async function updateFormTemplateForAdmin(
  templateId: string,
  input: UpsertFormTemplateInput,
): Promise<{ ok: true } | { ok: false; message: string }> {
  if (!UUID_RE.test(templateId)) {
    return { ok: false, message: "Invalid template id" }
  }
  if (!input.name.trim()) {
    return { ok: false, message: "Name is required." }
  }
  if (!input.fields.length) {
    return { ok: false, message: "At least one field is required." }
  }
  if (!FORM_TEMPLATE_STATUSES.includes(input.status)) {
    return { ok: false, message: "Invalid status." }
  }

  const db = getDb()
  const [existing] = await db
    .select({ id: formTemplates.id })
    .from(formTemplates)
    .where(eq(formTemplates.id, templateId))
    .limit(1)

  if (!existing) {
    return { ok: false, message: "Template not found" }
  }

  try {
    await db
      .update(formTemplates)
      .set({
        name: input.name.trim(),
        description: input.description.trim(),
        fields: input.fields,
        status: input.status,
        updatedAt: new Date(),
      })
      .where(eq(formTemplates.id, templateId))
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Update failed"
    return { ok: false, message: msg }
  }

  return { ok: true }
}

export async function deleteFormTemplateForAdmin(
  templateId: string,
): Promise<{ ok: true } | { ok: false; message: string }> {
  if (!UUID_RE.test(templateId)) {
    return { ok: false, message: "Invalid template id" }
  }

  const db = getDb()
  const [existing] = await db
    .select({ id: formTemplates.id })
    .from(formTemplates)
    .where(eq(formTemplates.id, templateId))
    .limit(1)

  if (!existing) {
    return { ok: false, message: "Template not found" }
  }

  try {
    await db.delete(formTemplates).where(eq(formTemplates.id, templateId))
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Delete failed"
    return { ok: false, message: msg }
  }

  return { ok: true }
}

export async function listActiveFormTemplatesForAdmin(): Promise<
  { id: string; name: string }[]
> {
  const db = getDb()
  return db
    .select({ id: formTemplates.id, name: formTemplates.name })
    .from(formTemplates)
    .where(eq(formTemplates.status, "active"))
    .orderBy(formTemplates.name)
}
