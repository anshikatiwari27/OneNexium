import { and, eq, sql, type SQL } from "drizzle-orm"

import { getDb } from "@/server/db/client"
import { projects, teamMembers, workspaceTemplates } from "@/server/db/schema"

import { ensureBuilderProjectScaffolded } from "@/server/ai/bootstrap-builder-project"

import { WorkspaceError } from "./errors"
import {
  clampProjectListPageSize,
  encodeProjectListCursor,
  parseProjectListCursor,
} from "./project-list-cursor"

export type ProjectListItem = {
  _id: string
  name: string
  description: string
  prompt: string
  visibility: "public" | "private"
  status: "active" | "generating" | "archived" | "building" | "failed" | "live" | "preview_ready"
  lastEditedAt: number
  _teamRole: "owner" | "editor" | "viewer"
  productionUrl?: string | null
  previewUrl?: string | null
  subdomain?: string | null
  previewBuildJobId?: string | null
  liveBuildJobId?: string | null
  builderMode?: string | null
  builderContext?: Record<string, unknown> | null
}

/** Filters applied in SQL before pagination (same semantics as the old client-side filters). */
export type ProjectListQuery = {
  cursor?: string | null
  limit?: number
  /** Case-insensitive substring on name or description; empty = no filter */
  search?: string
  status?: "all" | "active" | "archived" | "generating"
  scope?: "all" | "shared"
  /** When true and `cursor` is absent, also compute account-wide totals (one extra query). */
  includeRollup?: boolean
}

export type ProjectListPage = {
  items: ProjectListItem[]
  nextCursor: string | null
  /** Only when `includeRollup` was set and this was the first page (`cursor` empty). */
  rollup?: { total: number; sharedWithYou: number }
}

function toEpochMs(value: Date | string | number): number {
  if (value instanceof Date) return value.getTime()
  if (typeof value === "number") return value
  return new Date(value).getTime()
}

type ProjectRowForMap = Pick<
  typeof projects.$inferSelect,
  "id" | "name" | "description" | "prompt" | "visibility" | "status" | "lastEditedAt"
> & {
  // Permissive extras so legacy call sites that hand over the union-row shape
  // (with `userId`, `templateId`, etc.) keep compiling even though those
  // fields aren't read by the mapper.
  productionUrl?: string | null
  subdomain?: string | null
  [key: string]: unknown
}

const CLIENT_PROJECT_STATUSES: Array<ProjectListItem["status"]> = [
  "active",
  "generating",
  "archived",
  "building",
  "failed",
  "live",
  "preview_ready",
]

function mapProjectRow(
  row: ProjectRowForMap,
  role: ProjectListItem["_teamRole"],
): ProjectListItem {
  const status = CLIENT_PROJECT_STATUSES.includes(
    row.status as ProjectListItem["status"],
  )
    ? (row.status as ProjectListItem["status"])
    : "active"
  return {
    _id: row.id,
    name: row.name,
    description: row.description,
    prompt: row.prompt,
    visibility: row.visibility === "public" ? "public" : "private",
    status,
    lastEditedAt: toEpochMs(row.lastEditedAt),
    _teamRole: role,
    productionUrl: row.productionUrl ?? null,
    previewUrl: (row as Record<string, unknown>).previewUrl as string | null ?? null,
    subdomain: row.subdomain ?? null,
    previewBuildJobId: (row as Record<string, unknown>).previewBuildJobId as string | null ?? null,
    liveBuildJobId: (row as Record<string, unknown>).liveBuildJobId as string | null ?? null,
    builderMode: (row as Record<string, unknown>).builderMode as string | null ?? null,
    builderContext: (row as Record<string, unknown>).builderContext as Record<string, unknown> | null ?? null,
  }
}

function mapAccessRole(raw: string): "owner" | "editor" | "viewer" {
  if (raw === "owner") return "owner"
  if (raw === "editor") return "editor"
  return "viewer"
}

type ProjectUnionRow = {
  id: string
  user_id: string
  template_id: string | null
  name: string
  description: string
  prompt: string
  status: string
  visibility: string
  last_edited_at: Date
  created_at: Date
  production_url: string | null
  preview_url: string | null
  subdomain: string | null
  preview_build_job_id: string | null
  live_build_job_id: string | null
  builder_mode: string | null
  access_role: string
}

function normalizeProjectSearch(raw: string | undefined): string | null {
  const t = raw?.trim().slice(0, 240).toLowerCase() ?? ""
  return t.length ? t : null
}

function rowsFromExecute<T>(raw: unknown): T[] {
  if (Array.isArray(raw)) return raw as T[]
  if (
    raw &&
    typeof raw === "object" &&
    Array.isArray((raw as { rows?: T[] }).rows)
  ) {
    return (raw as { rows: T[] }).rows
  }
  return []
}

function toInt(v: unknown): number {
  if (typeof v === "number" && Number.isFinite(v)) return v
  if (typeof v === "string") {
    const n = Number.parseInt(v, 10)
    return Number.isFinite(n) ? n : 0
  }
  return 0
}

/**
 * Account-wide counts (ignores search / list filters) — used for page subtitles.
 */
export async function getProjectWorkspaceRollup(userId: string): Promise<{
  total: number
  sharedWithYou: number
}> {
  const db = getDb()
  const raw = await db.execute<{ total: unknown; shared_with_you: unknown }>(sql`
    SELECT
      COUNT(*)::int AS total,
      COUNT(*) FILTER (WHERE u.access_role <> 'owner')::int AS shared_with_you
    FROM (
      (
        SELECT 'owner'::text AS access_role
        FROM projects p
        WHERE p.user_id = ${userId}::uuid
      )
      UNION ALL
      (
        SELECT tm.role AS access_role
        FROM team_members tm
        INNER JOIN projects p ON p.id = tm.project_id
        WHERE tm.user_id = ${userId}::uuid AND p.user_id <> ${userId}::uuid
      )
    ) AS u
  `)
  const row = rowsFromExecute<{ total: unknown; shared_with_you: unknown }>(raw)[0]
  return {
    total: row ? toInt(row.total) : 0,
    sharedWithYou: row ? toInt(row.shared_with_you) : 0,
  }
}

/**
 * Paginated list: owned ∪ team-shared projects, ordered by `last_edited_at` (stable tie-break on `id`).
 */
export async function listProjectsPageForUser(
  userId: string,
  opts?: ProjectListQuery,
): Promise<ProjectListPage> {
  const db = getDb()
  const limit = clampProjectListPageSize(opts?.limit)
  const cursorPayload = parseProjectListCursor(opts?.cursor ?? null)
  const searchNorm = normalizeProjectSearch(opts?.search)
  const status = opts?.status ?? "all"
  const scope = opts?.scope ?? "all"

  const conditions: SQL[] = []
  if (searchNorm) {
    conditions.push(
      sql`(position(${searchNorm} in lower(u.name)) > 0 OR position(${searchNorm} in lower(u.description)) > 0)`,
    )
  }
  if (status !== "all") {
    conditions.push(sql`u.status = ${status}`)
  }
  if (scope === "shared") {
    conditions.push(sql`u.access_role <> 'owner'`)
  }
  if (cursorPayload) {
    conditions.push(
      sql`(u.last_edited_at, u.id) < (${cursorPayload.lastEditedAt}::timestamptz, ${cursorPayload.id}::uuid)`,
    )
  }

  const whereSql =
    conditions.length > 0 ? sql`WHERE ${sql.join(conditions, sql` AND `)}` : sql``

  const raw = await db.execute<ProjectUnionRow>(sql`
    SELECT * FROM (
      (
        SELECT p.id, p.user_id, p.template_id, p.name, p.description, p.prompt, p.status, p.visibility, p.last_edited_at, p.created_at,
               p.production_url, p.preview_url, p.subdomain, p.preview_build_job_id, p.live_build_job_id,
               p.builder_mode,
               'owner'::text AS access_role
        FROM projects p
        WHERE p.user_id = ${userId}::uuid
      )
      UNION ALL
      (
        SELECT p.id, p.user_id, p.template_id, p.name, p.description, p.prompt, p.status, p.visibility, p.last_edited_at, p.created_at,
               p.production_url, p.preview_url, p.subdomain, p.preview_build_job_id, p.live_build_job_id,
               p.builder_mode,
               tm.role AS access_role
        FROM team_members tm
        INNER JOIN projects p ON p.id = tm.project_id
        WHERE tm.user_id = ${userId}::uuid AND p.user_id <> ${userId}::uuid
      )
    ) AS u
    ${whereSql}
    ORDER BY u.last_edited_at DESC, u.id DESC
    LIMIT ${limit + 1}
  `)

  const list = rowsFromExecute<ProjectUnionRow>(raw)
  const hasMore = list.length > limit
  const batch = hasMore ? list.slice(0, limit) : list
  const last = batch[batch.length - 1]
  const nextCursor =
    hasMore && last
      ? encodeProjectListCursor(
          last.last_edited_at instanceof Date
            ? last.last_edited_at
            : new Date(last.last_edited_at as unknown as string),
          last.id,
        )
      : null

  const items = batch.map((r) =>
    mapProjectRow(
      {
        id: r.id,
        userId: r.user_id,
        templateId: r.template_id,
        name: r.name,
        description: r.description,
        prompt: r.prompt,
        status: r.status,
        visibility: r.visibility,
        lastEditedAt: r.last_edited_at as unknown as Date,
        createdAt: r.created_at as unknown as Date,
        productionUrl: r.production_url,
        previewUrl: r.preview_url,
        subdomain: r.subdomain,
        previewBuildJobId: r.preview_build_job_id,
        liveBuildJobId: r.live_build_job_id,
        builderMode: r.builder_mode,
        builderContext: null,
      },
      mapAccessRole(r.access_role),
    ),
  )

  if (opts?.includeRollup && !cursorPayload) {
    const rollup = await getProjectWorkspaceRollup(userId)
    return { items, nextCursor, rollup }
  }

  return { items, nextCursor }
}

/**
 * Projects where the user may send team invites: owned projects, plus projects
 * shared with them as **editor** (viewers cannot invite — matches `canManageTeam`).
 */
export async function listInviteEligibleProjectsPageForUser(
  userId: string,
  opts?: { cursor?: string | null; limit?: number },
): Promise<ProjectListPage> {
  const db = getDb()
  const limit = clampProjectListPageSize(opts?.limit)
  const cursorPayload = parseProjectListCursor(opts?.cursor ?? null)

  const cursorSql = cursorPayload
    ? sql`AND (u.last_edited_at, u.id) < (${cursorPayload.lastEditedAt}::timestamptz, ${cursorPayload.id}::uuid)`
    : sql``

  const raw = await db.execute<ProjectUnionRow>(sql`
    SELECT u.id, u.user_id, u.template_id, u.name, u.description, u.prompt, u.status, u.visibility, u.last_edited_at, u.created_at,
           u.production_url, u.preview_url, u.subdomain, u.preview_build_job_id, u.live_build_job_id,
           u.builder_mode, u.access_role
    FROM (
      (
        SELECT p.id, p.user_id, p.template_id, p.name, p.description, p.prompt, p.status, p.visibility, p.last_edited_at, p.created_at,
               p.production_url, p.preview_url, p.subdomain, p.preview_build_job_id, p.live_build_job_id,
               p.builder_mode,
               'owner'::text AS access_role
        FROM projects p
        WHERE p.user_id = ${userId}::uuid
      )
      UNION ALL
      (
        SELECT p.id, p.user_id, p.template_id, p.name, p.description, p.prompt, p.status, p.visibility, p.last_edited_at, p.created_at,
               p.production_url, p.preview_url, p.subdomain, p.preview_build_job_id, p.live_build_job_id,
               p.builder_mode,
               tm.role AS access_role
        FROM team_members tm
        INNER JOIN projects p ON p.id = tm.project_id
        WHERE tm.user_id = ${userId}::uuid
          AND p.user_id <> ${userId}::uuid
          AND tm.role = 'editor'
      )
    ) AS u
    ${cursorSql}
    ORDER BY u.last_edited_at DESC, u.id DESC
    LIMIT ${limit + 1}
  `)

  const list = rowsFromExecute<ProjectUnionRow>(raw)
  const hasMore = list.length > limit
  const batch = hasMore ? list.slice(0, limit) : list
  const last = batch[batch.length - 1]
  const nextCursor =
    hasMore && last
      ? encodeProjectListCursor(
          last.last_edited_at instanceof Date
            ? last.last_edited_at
            : new Date(last.last_edited_at as unknown as string),
          last.id,
        )
      : null

  const items = batch.map((r) =>
    mapProjectRow(
      {
        id: r.id,
        userId: r.user_id,
        templateId: r.template_id,
        name: r.name,
        description: r.description,
        prompt: r.prompt,
        status: r.status,
        visibility: r.visibility,
        lastEditedAt: r.last_edited_at as unknown as Date,
        createdAt: r.created_at as unknown as Date,
        productionUrl: r.production_url,
        previewUrl: r.preview_url,
        subdomain: r.subdomain,
        previewBuildJobId: r.preview_build_job_id,
        liveBuildJobId: r.live_build_job_id,
        builderMode: r.builder_mode,
        builderContext: null,
      },
      mapAccessRole(r.access_role),
    ),
  )

  return { items, nextCursor }
}

/**
 * Distinct project IDs where the user may manage team invites (owner, or **editor** on a shared
 * project). Used for account-wide pending-invite views (Settings → Team) without paginating the
 * full project list.
 */
export async function listInviteEligibleProjectIdsForUser(userId: string): Promise<string[]> {
  const db = getDb()
  const raw = await db.execute<{ id: string }>(sql`
    SELECT DISTINCT t.id
    FROM (
      SELECT p.id
      FROM projects p
      WHERE p.user_id = ${userId}::uuid
      UNION ALL
      SELECT p.id
      FROM team_members tm
      INNER JOIN projects p ON p.id = tm.project_id
      WHERE tm.user_id = ${userId}::uuid
        AND p.user_id <> ${userId}::uuid
        AND tm.role = 'editor'
    ) AS t(id)
  `)
  return rowsFromExecute<{ id: string }>(raw).map((r) => r.id)
}

/** Projects the user owns — for invites and owner-only pickers (paginated). */
export async function listOwnedProjectsPageForUser(
  userId: string,
  opts?: { cursor?: string | null; limit?: number },
): Promise<ProjectListPage> {
  const db = getDb()
  const limit = clampProjectListPageSize(opts?.limit)
  const cursorPayload = parseProjectListCursor(opts?.cursor ?? null)

  const cursorSql = cursorPayload
    ? sql`AND (p.last_edited_at, p.id) < (${cursorPayload.lastEditedAt}::timestamptz, ${cursorPayload.id}::uuid)`
    : sql``

  const raw = await db.execute<ProjectUnionRow>(sql`
    SELECT p.id, p.user_id, p.template_id, p.name, p.description, p.prompt, p.status, p.visibility, p.last_edited_at, p.created_at,
           p.production_url, p.preview_url, p.subdomain, p.preview_build_job_id, p.live_build_job_id,
           p.builder_mode,
           'owner'::text AS access_role
    FROM projects p
    WHERE p.user_id = ${userId}::uuid
    ${cursorSql}
    ORDER BY p.last_edited_at DESC, p.id DESC
    LIMIT ${limit + 1}
  `)

  const list = rowsFromExecute<ProjectUnionRow>(raw)
  const hasMore = list.length > limit
  const batch = hasMore ? list.slice(0, limit) : list
  const last = batch[batch.length - 1]
  const nextCursor =
    hasMore && last
      ? encodeProjectListCursor(
          last.last_edited_at instanceof Date
            ? last.last_edited_at
            : new Date(last.last_edited_at as unknown as string),
          last.id,
        )
      : null

  const items = batch.map((r) =>
    mapProjectRow(
      {
        id: r.id,
        userId: r.user_id,
        templateId: r.template_id,
        name: r.name,
        description: r.description,
        prompt: r.prompt,
        status: r.status,
        visibility: r.visibility,
        lastEditedAt: r.last_edited_at as unknown as Date,
        createdAt: r.created_at as unknown as Date,
        productionUrl: r.production_url,
        previewUrl: r.preview_url,
        subdomain: r.subdomain,
        previewBuildJobId: r.preview_build_job_id,
        liveBuildJobId: r.live_build_job_id,
        builderMode: r.builder_mode,
        builderContext: null,
      },
      "owner",
    ),
  )

  return { items, nextCursor }
}

type AccessRow = {
  project: typeof projects.$inferSelect
  memberRole: string | null
}

async function fetchProjectAccessRow(
  userId: string,
  projectId: string,
): Promise<AccessRow | undefined> {
  const db = getDb()
  const rows = await db
    .select({
      project: projects,
      memberRole: teamMembers.role,
    })
    .from(projects)
    .leftJoin(
      teamMembers,
      and(eq(teamMembers.projectId, projects.id), eq(teamMembers.userId, userId)),
    )
    .where(eq(projects.id, projectId))
    .limit(1)

  return rows[0]
}

export async function getProjectForUser(
  userId: string,
  projectId: string,
): Promise<ProjectListItem | null> {
  const row = await fetchProjectAccessRow(userId, projectId)
  if (!row) return null

  const { project, memberRole } = row
  if (project.userId === userId) {
    return mapProjectRow(project, "owner")
  }
  if (!memberRole) return null
  return mapProjectRow(project, memberRole === "editor" ? "editor" : "viewer")
}

export async function createProject(
  userId: string,
  input: {
    name: string
    description: string
    prompt: string
    visibility: "public" | "private"
    /** When set, must reference a published row in `workspace_templates`. */
    templateId?: string | null
  },
  options?: {
    /**
     * DB `projects.status` for the insert. Use `generating` when a server-side
     * bootstrap turn runs immediately after creation (`/api/projects/bootstrap-build`).
     */
    initialStatus?: ProjectListItem["status"]
    /**
     * When true, skip `ensureBuilderProjectScaffolded` in this call (e.g. bootstrap
     * returns 202 quickly and scaffolds inside `after()` with the first build).
     */
    deferScaffold?: boolean
    /** Initial builder mode for the three-mode pipeline. */
    builderMode?: string | null
  },
): Promise<string> {
  const db = getDb()

  let templateIdForInsert: string | undefined
  const rawTemplateId = input.templateId?.trim()
  if (rawTemplateId) {
    const tplRows = await db
      .select({ id: workspaceTemplates.id })
      .from(workspaceTemplates)
      .where(
        and(
          eq(workspaceTemplates.id, rawTemplateId),
          eq(workspaceTemplates.isPublished, true),
        ),
      )
      .limit(1)
    if (!tplRows[0]) {
      throw new WorkspaceError("BAD_REQUEST", "Invalid or unavailable template.")
    }
    templateIdForInsert = rawTemplateId
  }

  const [row] = await db
    .insert(projects)
    .values({
      userId,
      ...(templateIdForInsert ? { templateId: templateIdForInsert } : {}),
      name: input.name.trim(),
      description: input.description.trim(),
      prompt: input.prompt.trim(),
      visibility: input.visibility,
      status: options?.initialStatus ?? "active",
      ...(options?.builderMode ? { builderMode: options.builderMode } : {}),
      lastEditedAt: new Date(),
    })
    .returning({ id: projects.id })

  if (!row) {
    throw new WorkspaceError("SERVER", "Failed to create project")
  }

  if (!options?.deferScaffold) {
    try {
      await ensureBuilderProjectScaffolded({
        userId,
        workspaceId: null,
        projectId: row.id,
      })
    } catch (err) {
      console.error(
        "[createProject] AI core create_project (non-fatal, chat can recover):",
        err,
      )
    }
  }

  return row.id
}

export async function renameProject(
  userId: string,
  projectId: string,
  name: string,
): Promise<void> {
  const db = getDb()
  const rows = await db
    .select({ userId: projects.userId })
    .from(projects)
    .where(eq(projects.id, projectId))
    .limit(1)
  const project = rows[0]
  if (!project) {
    throw new WorkspaceError("NOT_FOUND", "Project not found")
  }
  if (project.userId !== userId) {
    throw new WorkspaceError("FORBIDDEN", "Only the owner can rename this project")
  }
  await db
    .update(projects)
    .set({ name: name.trim(), lastEditedAt: new Date() })
    .where(eq(projects.id, projectId))
}

export async function deleteProject(userId: string, projectId: string): Promise<void> {
  const db = getDb()
  const rows = await db
    .select({ userId: projects.userId })
    .from(projects)
    .where(eq(projects.id, projectId))
    .limit(1)
  const project = rows[0]
  if (!project) {
    throw new WorkspaceError("NOT_FOUND", "Project not found")
  }
  if (project.userId !== userId) {
    throw new WorkspaceError("FORBIDDEN", "Only the owner can delete this project")
  }
  await db.delete(projects).where(eq(projects.id, projectId))
}

export async function assertProjectAccess(
  userId: string,
  projectId: string,
): Promise<{ project: typeof projects.$inferSelect; role: "owner" | "editor" | "viewer" }> {
  const row = await fetchProjectAccessRow(userId, projectId)
  if (!row) {
    throw new WorkspaceError("NOT_FOUND", "Project not found")
  }

  const { project, memberRole } = row
  if (project.userId === userId) {
    return { project, role: "owner" }
  }
  if (!memberRole) {
    throw new WorkspaceError("FORBIDDEN", "You do not have access to this project")
  }
  return {
    project,
    role: memberRole === "editor" ? "editor" : "viewer",
  }
}

/** Owner or editor may invite; viewer may not */
export function canManageTeam(role: "owner" | "editor" | "viewer"): boolean {
  return role === "owner" || role === "editor"
}
