import { and, count, desc, eq, ilike, or } from "drizzle-orm"

import { getDb } from "@/server/db/client"
import {
  formSubmissions,
  formTemplates,
  careerPostings,
  type FormFieldDef,
} from "@/server/db/schema"

import { UUID_RE } from "./ids"
import {
  type PaginatedResult,
  parsePagination,
  toPaginatedResult,
} from "./types"
import { escapeLikeUserInput } from "./like-escape"

export const SUBMISSION_STATUSES = ["new", "reviewed", "shortlisted", "rejected"] as const
export type SubmissionStatus = (typeof SUBMISSION_STATUSES)[number]
export type SubmissionStatusFilter = "all" | SubmissionStatus

export type AdminSubmissionListRow = {
  id: string
  submitterName: string | null
  submitterEmail: string | null
  formTemplateName: string
  careerPostingTitle: string | null
  status: string
  createdAt: Date
}

export type AdminSubmissionDetail = {
  id: string
  submitterName: string | null
  submitterEmail: string | null
  data: Record<string, string>
  fields: FormFieldDef[]
  formTemplateName: string
  careerPostingTitle: string | null
  careerPostingSlug: string | null
  status: string
  createdAt: Date
}

export function parseSubmissionStatusFilter(
  raw: string | null | undefined,
): SubmissionStatusFilter {
  if (raw === "new" || raw === "reviewed" || raw === "shortlisted" || raw === "rejected") return raw
  return "all"
}

export async function listFormSubmissionsForAdmin(opts: {
  q?: string | null
  page?: string | null
  pageSize?: string | null
  status?: SubmissionStatusFilter
  careerPostingId?: string | null
}): Promise<PaginatedResult<AdminSubmissionListRow>> {
  const { page, pageSize } = parsePagination(opts.page, opts.pageSize)
  const offset = (page - 1) * pageSize
  const db = getDb()

  const conditions: ReturnType<typeof eq>[] = []

  if (opts.status && opts.status !== "all") {
    conditions.push(eq(formSubmissions.status, opts.status))
  }
  if (opts.careerPostingId && UUID_RE.test(opts.careerPostingId)) {
    conditions.push(eq(formSubmissions.careerPostingId, opts.careerPostingId))
  }

  const trimmed = opts.q?.trim()
  if (trimmed) {
    const pattern = `%${escapeLikeUserInput(trimmed)}%`
    const search = or(
      ilike(formSubmissions.submitterName, pattern),
      ilike(formSubmissions.submitterEmail, pattern),
    )
    if (search) conditions.push(search)
  }

  const combined = conditions.length > 0 ? and(...conditions) : undefined

  const [countRow] = await db
    .select({ c: count() })
    .from(formSubmissions)
    .where(combined)

  const total = Number(countRow?.c ?? 0)

  const rows = await db
    .select({
      id: formSubmissions.id,
      submitterName: formSubmissions.submitterName,
      submitterEmail: formSubmissions.submitterEmail,
      formTemplateName: formTemplates.name,
      careerPostingTitle: careerPostings.title,
      status: formSubmissions.status,
      createdAt: formSubmissions.createdAt,
    })
    .from(formSubmissions)
    .leftJoin(formTemplates, eq(formSubmissions.formTemplateId, formTemplates.id))
    .leftJoin(careerPostings, eq(formSubmissions.careerPostingId, careerPostings.id))
    .where(combined)
    .orderBy(desc(formSubmissions.createdAt))
    .limit(pageSize)
    .offset(offset)

  const items: AdminSubmissionListRow[] = rows.map((r) => ({
    id: r.id,
    submitterName: r.submitterName,
    submitterEmail: r.submitterEmail,
    formTemplateName: r.formTemplateName ?? "Unknown",
    careerPostingTitle: r.careerPostingTitle,
    status: r.status,
    createdAt: r.createdAt,
  }))

  return toPaginatedResult(items, total, page, pageSize)
}

export async function getFormSubmissionDetailForAdmin(
  submissionId: string,
): Promise<AdminSubmissionDetail | null> {
  if (!UUID_RE.test(submissionId)) return null
  const db = getDb()

  const [row] = await db
    .select({
      id: formSubmissions.id,
      submitterName: formSubmissions.submitterName,
      submitterEmail: formSubmissions.submitterEmail,
      data: formSubmissions.data,
      status: formSubmissions.status,
      createdAt: formSubmissions.createdAt,
      formTemplateId: formSubmissions.formTemplateId,
      formTemplateName: formTemplates.name,
      formTemplateFields: formTemplates.fields,
      careerPostingTitle: careerPostings.title,
      careerPostingSlug: careerPostings.slug,
    })
    .from(formSubmissions)
    .leftJoin(formTemplates, eq(formSubmissions.formTemplateId, formTemplates.id))
    .leftJoin(careerPostings, eq(formSubmissions.careerPostingId, careerPostings.id))
    .where(eq(formSubmissions.id, submissionId))
    .limit(1)

  if (!row) return null

  return {
    id: row.id,
    submitterName: row.submitterName,
    submitterEmail: row.submitterEmail,
    data: (row.data ?? {}) as Record<string, string>,
    fields: Array.isArray(row.formTemplateFields) ? (row.formTemplateFields as FormFieldDef[]) : [],
    formTemplateName: row.formTemplateName ?? "Unknown",
    careerPostingTitle: row.careerPostingTitle,
    careerPostingSlug: row.careerPostingSlug,
    status: row.status,
    createdAt: row.createdAt,
  }
}

export async function updateFormSubmissionStatusForAdmin(
  submissionId: string,
  status: SubmissionStatus,
): Promise<{ ok: true } | { ok: false; message: string }> {
  if (!UUID_RE.test(submissionId)) {
    return { ok: false, message: "Invalid submission id" }
  }
  if (!SUBMISSION_STATUSES.includes(status)) {
    return { ok: false, message: "Invalid status" }
  }

  const db = getDb()
  const [existing] = await db
    .select({ id: formSubmissions.id })
    .from(formSubmissions)
    .where(eq(formSubmissions.id, submissionId))
    .limit(1)

  if (!existing) {
    return { ok: false, message: "Submission not found" }
  }

  try {
    await db
      .update(formSubmissions)
      .set({ status })
      .where(eq(formSubmissions.id, submissionId))
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Update failed"
    return { ok: false, message: msg }
  }

  return { ok: true }
}
