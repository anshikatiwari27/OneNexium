import { count, desc, eq, ilike, or } from "drizzle-orm"

import { getDb } from "@/server/db/client"
import { projects, users, workspaces } from "@/server/db/schema"

import { escapeLikeUserInput } from "./like-escape"
import { UUID_RE } from "./ids"
import {
  type PaginatedResult,
  parsePagination,
  toPaginatedResult,
} from "./types"

export { UUID_RE } from "./ids"

export type AdminUserRow = {
  id: string
  email: string
  name: string | null
  /** Profile image URL (OAuth providers) — optional. */
  image: string | null
  hasCompletedOnboarding: boolean
  emailVerifiedAt: Date | null
  createdAt: Date
}

function buildUserSearchWhere(q: string | undefined) {
  const trimmed = q?.trim()
  if (!trimmed) return undefined
  if (UUID_RE.test(trimmed)) {
    return eq(users.id, trimmed)
  }
  const pattern = `%${escapeLikeUserInput(trimmed)}%`
  return or(ilike(users.email, pattern), ilike(users.name, pattern))
}

export async function listUsersForAdmin(opts: {
  q?: string | null
  page?: string | null
  pageSize?: string | null
}): Promise<PaginatedResult<AdminUserRow>> {
  const { page, pageSize } = parsePagination(opts.page, opts.pageSize)
  const offset = (page - 1) * pageSize
  const db = getDb()
  const where = buildUserSearchWhere(opts.q ?? undefined)

  const [countRow] = await db
    .select({ c: count() })
    .from(users)
    .where(where)

  const total = Number(countRow?.c ?? 0)

  const rows = await db
    .select({
      id: users.id,
      email: users.email,
      name: users.name,
      image: users.image,
      hasCompletedOnboarding: users.hasCompletedOnboarding,
      emailVerifiedAt: users.emailVerifiedAt,
      createdAt: users.createdAt,
    })
    .from(users)
    .where(where)
    .orderBy(desc(users.createdAt))
    .limit(pageSize)
    .offset(offset)

  return toPaginatedResult(rows, total, page, pageSize)
}

export type AdminUserProjectRow = {
  id: string
  name: string
  status: string
  subdomain: string | null
  createdAt: Date
}

export type AdminUserWorkspaceRow = {
  id: string
  name: string
  createdAt: Date
}

/**
 * Public profile + operational fields for a single user. Never exposes password hashes or
 * reset tokens to callers — only a boolean `hasPassword` for support triage.
 */
export type AdminUserDetail = {
  id: string
  email: string
  name: string | null
  image: string | null
  hasPassword: boolean
  emailVerifiedAt: Date | null
  hasCompletedOnboarding: boolean
  onboardingRole: string | null
  onboardingGoal: string | null
  isPlatformAdmin: boolean
  createdAt: Date
  updatedAt: Date
  projectCount: number
  projects: AdminUserProjectRow[]
  workspaces: AdminUserWorkspaceRow[]
}

/**
 * `null` if the id is not a valid UUID or no row exists.
 */
export async function getUserDetailForAdmin(
  userId: string,
): Promise<AdminUserDetail | null> {
  if (!UUID_RE.test(userId)) return null
  const db = getDb()

  const [row] = await db
    .select({
      id: users.id,
      email: users.email,
      name: users.name,
      image: users.image,
      passwordHash: users.passwordHash,
      emailVerifiedAt: users.emailVerifiedAt,
      hasCompletedOnboarding: users.hasCompletedOnboarding,
      onboardingRole: users.onboardingRole,
      onboardingGoal: users.onboardingGoal,
      isPlatformAdmin: users.isPlatformAdmin,
      createdAt: users.createdAt,
      updatedAt: users.updatedAt,
    })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1)

  if (!row) return null

  const [countRow] = await db
    .select({ c: count() })
    .from(projects)
    .where(eq(projects.userId, userId))
  const projectCount = Number(countRow?.c ?? 0)

  const [projectList, spaceList] = await Promise.all([
    db
      .select({
        id: projects.id,
        name: projects.name,
        status: projects.status,
        subdomain: projects.subdomain,
        createdAt: projects.createdAt,
      })
      .from(projects)
      .where(eq(projects.userId, userId))
      .orderBy(desc(projects.createdAt))
      .limit(50),
    db
      .select({
        id: workspaces.id,
        name: workspaces.name,
        createdAt: workspaces.createdAt,
      })
      .from(workspaces)
      .where(eq(workspaces.ownerUserId, userId))
      .orderBy(desc(workspaces.createdAt)),
  ])

  return {
    id: row.id,
    email: row.email,
    name: row.name,
    image: row.image,
    hasPassword: row.passwordHash != null && row.passwordHash.length > 0,
    emailVerifiedAt: row.emailVerifiedAt,
    hasCompletedOnboarding: row.hasCompletedOnboarding,
    onboardingRole: row.onboardingRole,
    onboardingGoal: row.onboardingGoal,
    isPlatformAdmin: row.isPlatformAdmin,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    projectCount,
    projects: projectList,
    workspaces: spaceList,
  }
}
