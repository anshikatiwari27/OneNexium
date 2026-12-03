import {
  and,
  count,
  desc,
  eq,
  ilike,
  inArray,
  or,
} from "drizzle-orm"
import type { SQL } from "drizzle-orm"

import { getDb } from "@/server/db/client"
import { buildJobs, projects, users } from "@/server/db/schema"

import { escapeLikeUserInput } from "./like-escape"
import { UUID_RE } from "./ids"
import {
  type PaginatedResult,
  parsePagination,
  toPaginatedResult,
} from "./types"

export type AdminBuildJobRow = {
  id: string
  projectId: string
  projectName: string
  ownerEmail: string
  status: string
  attempt: number
  imageTag: string | null
  startedAt: Date
  finishedAt: Date | null
}

function buildJobFilterWhere(
  q: string | undefined,
  status: string | undefined,
): SQL | undefined {
  const conds: SQL[] = []
  if (status?.trim()) {
    conds.push(eq(buildJobs.status, status.trim()))
  }
  if (q?.trim()) {
    const t = q.trim()
    if (UUID_RE.test(t)) {
      conds.push(
        or(
          eq(buildJobs.id, t),
          eq(buildJobs.projectId, t),
          eq(projects.id, t),
        )!,
      )
    } else {
      const pattern = `%${escapeLikeUserInput(t)}%`
      conds.push(
        or(
          ilike(projects.name, pattern),
          ilike(users.email, pattern),
        )!,
      )
    }
  }
  if (conds.length === 0) return undefined
  if (conds.length === 1) return conds[0]
  return and(...conds)!
}

export async function listBuildJobsForAdmin(opts: {
  q?: string | null
  status?: string | null
  page?: string | null
  pageSize?: string | null
}): Promise<PaginatedResult<AdminBuildJobRow>> {
  const { page, pageSize } = parsePagination(opts.page, opts.pageSize)
  const offset = (page - 1) * pageSize
  const db = getDb()
  const where = buildJobFilterWhere(
    opts.q ?? undefined,
    opts.status ?? undefined,
  )

  const [countRow] = await db
    .select({ c: count() })
    .from(buildJobs)
    .innerJoin(projects, eq(buildJobs.projectId, projects.id))
    .innerJoin(users, eq(projects.userId, users.id))
    .where(where)

  const total = Number(countRow?.c ?? 0)

  const rows = await db
    .select({
      id: buildJobs.id,
      projectId: buildJobs.projectId,
      projectName: projects.name,
      ownerEmail: users.email,
      status: buildJobs.status,
      attempt: buildJobs.attempt,
      imageTag: buildJobs.imageTag,
      startedAt: buildJobs.startedAt,
      finishedAt: buildJobs.finishedAt,
    })
    .from(buildJobs)
    .innerJoin(projects, eq(buildJobs.projectId, projects.id))
    .innerJoin(users, eq(projects.userId, users.id))
    .where(where)
    .orderBy(desc(buildJobs.startedAt))
    .limit(pageSize)
    .offset(offset)

  return toPaginatedResult(rows, total, page, pageSize)
}

/**
 * Build history for a single project (admin project detail). Returns empty when `projectId`
 * is not a valid UUID; callers with a real project use this with the known id.
 */
export async function listBuildJobsForProjectForAdmin(opts: {
  projectId: string
  page?: string | null
  pageSize?: string | null
}): Promise<PaginatedResult<AdminBuildJobRow>> {
  if (!UUID_RE.test(opts.projectId)) {
    const { pageSize } = parsePagination("1", opts.pageSize)
    return toPaginatedResult([], 0, 1, pageSize)
  }
  const { page, pageSize } = parsePagination(opts.page, opts.pageSize)
  const offset = (page - 1) * pageSize
  const db = getDb()
  const where = eq(buildJobs.projectId, opts.projectId)

  const [countRow] = await db
    .select({ c: count() })
    .from(buildJobs)
    .where(where)
  const total = Number(countRow?.c ?? 0)

  const rows = await db
    .select({
      id: buildJobs.id,
      projectId: buildJobs.projectId,
      projectName: projects.name,
      ownerEmail: users.email,
      status: buildJobs.status,
      attempt: buildJobs.attempt,
      imageTag: buildJobs.imageTag,
      startedAt: buildJobs.startedAt,
      finishedAt: buildJobs.finishedAt,
    })
    .from(buildJobs)
    .innerJoin(projects, eq(buildJobs.projectId, projects.id))
    .innerJoin(users, eq(projects.userId, users.id))
    .where(where)
    .orderBy(desc(buildJobs.startedAt))
    .limit(pageSize)
    .offset(offset)

  return toPaginatedResult(rows, total, page, pageSize)
}

/** Recent non-success builds for the overview / triage. */
export async function listRecentProblemBuildsForAdmin(
  limit = 30,
): Promise<AdminBuildJobRow[]> {
  const db = getDb()
  return db
    .select({
      id: buildJobs.id,
      projectId: buildJobs.projectId,
      projectName: projects.name,
      ownerEmail: users.email,
      status: buildJobs.status,
      attempt: buildJobs.attempt,
      imageTag: buildJobs.imageTag,
      startedAt: buildJobs.startedAt,
      finishedAt: buildJobs.finishedAt,
    })
    .from(buildJobs)
    .innerJoin(projects, eq(buildJobs.projectId, projects.id))
    .innerJoin(users, eq(projects.userId, users.id))
    .where(inArray(buildJobs.status, ["failed", "healing"]))
    .orderBy(desc(buildJobs.startedAt))
    .limit(limit)
}
