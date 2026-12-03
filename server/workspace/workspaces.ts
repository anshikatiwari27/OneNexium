/**
 * Workspace CRUD helpers for the branded-business entity added in migration 0006.
 *
 * A workspace is the user's "business identity" — industry, name, brand color,
 * font style, and (optional) logo.  Every project belongs to exactly one
 * workspace.  During onboarding we auto-create one for the signed-in user; on
 * legacy users, `ensureWorkspaceForUser` lazily back-fills a default.
 */
import { and, eq } from "drizzle-orm"

import { getDb } from "@/server/db/client"
import {
  projects,
  users,
  workspaces,
  type NewWorkspaceRow,
  type WorkspaceRow,
} from "@/server/db/schema"

import { WorkspaceError } from "./errors"

export interface WorkspaceInput {
  name: string
  industry?: string | null
  description?: string | null
  brandColor?: string | null
  fontStyle?: string | null
  logoAssetKey?: string | null
}

function sanitiseInput(input: Partial<WorkspaceInput>): Partial<NewWorkspaceRow> {
  const patch: Partial<NewWorkspaceRow> = {}
  if (typeof input.name === "string") patch.name = input.name.trim().slice(0, 80)
  if (typeof input.industry === "string") patch.industry = input.industry.trim().slice(0, 80)
  if (typeof input.description === "string") patch.description = input.description.trim().slice(0, 500)
  if (typeof input.brandColor === "string") patch.brandColor = input.brandColor.trim().slice(0, 12)
  if (typeof input.fontStyle === "string") patch.fontStyle = input.fontStyle.trim().slice(0, 40)
  if (typeof input.logoAssetKey === "string") patch.logoAssetKey = input.logoAssetKey.trim().slice(0, 200)
  return patch
}

export async function getOwnedWorkspace(
  userId: string,
  workspaceId: string,
): Promise<WorkspaceRow | null> {
  const db = getDb()
  const rows = await db
    .select()
    .from(workspaces)
    .where(and(eq(workspaces.id, workspaceId), eq(workspaces.ownerUserId, userId)))
    .limit(1)
  return rows[0] ?? null
}

export async function listWorkspacesForUser(userId: string): Promise<WorkspaceRow[]> {
  const db = getDb()
  return await db
    .select()
    .from(workspaces)
    .where(eq(workspaces.ownerUserId, userId))
}

/**
 * Returns the user's primary workspace, creating a default one if none exists.
 * Safe to call repeatedly — the creation path is idempotent within a request.
 */
export async function ensureWorkspaceForUser(
  userId: string,
  fallback?: Partial<WorkspaceInput>,
): Promise<WorkspaceRow> {
  const existing = await listWorkspacesForUser(userId)
  if (existing.length > 0 && existing[0]) return existing[0]

  const db = getDb()
  const [user] = await db
    .select({ name: users.name, email: users.email })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1)
  if (!user) {
    throw new WorkspaceError("NOT_FOUND", "User not found when creating workspace")
  }

  const patch = sanitiseInput(fallback ?? {})
  const row: NewWorkspaceRow = {
    ownerUserId: userId,
    name:
      patch.name ??
      (user.name?.trim() || user.email.split("@")[0] || "My Workspace"),
    industry: patch.industry ?? null,
    description: patch.description ?? null,
    brandColor: patch.brandColor ?? null,
    fontStyle: patch.fontStyle ?? null,
    logoAssetKey: patch.logoAssetKey ?? null,
  }

  const [inserted] = await db.insert(workspaces).values(row).returning()
  if (!inserted) {
    throw new WorkspaceError("SERVER", "Failed to create workspace")
  }
  return inserted
}

export async function updateWorkspace(
  userId: string,
  workspaceId: string,
  input: Partial<WorkspaceInput>,
): Promise<WorkspaceRow> {
  const patch = sanitiseInput(input)
  if (Object.keys(patch).length === 0) {
    const current = await getOwnedWorkspace(userId, workspaceId)
    if (!current) throw new WorkspaceError("NOT_FOUND", "Workspace not found")
    return current
  }

  const db = getDb()
  const [updated] = await db
    .update(workspaces)
    .set({ ...patch, updatedAt: new Date() })
    .where(and(eq(workspaces.id, workspaceId), eq(workspaces.ownerUserId, userId)))
    .returning()
  if (!updated) throw new WorkspaceError("NOT_FOUND", "Workspace not found")
  return updated
}

export type CompleteBusinessOnboardingInput = WorkspaceInput

/**
 * Creates (or updates) the user's primary workspace during onboarding.  If one
 * already exists, all non-null fields in the input are merged into it.
 */
export async function completeBusinessOnboarding(
  userId: string,
  input: CompleteBusinessOnboardingInput,
): Promise<WorkspaceRow> {
  const trimmedName = input.name?.trim()
  if (!trimmedName) {
    throw new WorkspaceError("BAD_REQUEST", "Business name is required")
  }

  const existing = await listWorkspacesForUser(userId)
  const first = existing[0]
  if (first) {
    return await updateWorkspace(userId, first.id, input)
  }
  return await ensureWorkspaceForUser(userId, input)
}

/**
 * Returns the workspace that owns a given project, scoped to the user so a
 * stolen project id can't leak across accounts.
 */
export async function getWorkspaceForProject(
  userId: string,
  projectId: string,
): Promise<WorkspaceRow | null> {
  const db = getDb()
  const rows = await db
    .select({ workspace: workspaces })
    .from(projects)
    .leftJoin(workspaces, eq(workspaces.id, projects.workspaceId))
    .where(and(eq(projects.id, projectId), eq(projects.userId, userId)))
    .limit(1)
  return rows[0]?.workspace ?? null
}
