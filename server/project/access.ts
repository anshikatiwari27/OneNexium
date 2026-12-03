import { WorkspaceError } from "@/server/workspace/errors"
import {
  assertProjectAccess,
  canManageTeam,
  type ProjectListItem,
} from "@/server/workspace/projects"
import { projects } from "@/server/db/schema"

export type ProjectRole = "owner" | "editor" | "viewer"

export type ProjectAccess = {
  project: typeof projects.$inferSelect
  role: ProjectRole
}

/**
 * Resolve project + role, defaulting to read access. All project-scoped server
 * modules must go through this helper so RBAC is enforced in one place.
 */
export async function requireProjectAccess(
  userId: string,
  projectId: string,
): Promise<ProjectAccess> {
  return assertProjectAccess(userId, projectId)
}

/**
 * Resolve project + role and throw FORBIDDEN unless the caller can write
 * (owner or editor). Viewers get a read-only experience in the panels.
 */
export async function requireProjectWriteAccess(
  userId: string,
  projectId: string,
): Promise<ProjectAccess> {
  const access = await assertProjectAccess(userId, projectId)
  if (!canManageTeam(access.role)) {
    throw new WorkspaceError(
      "FORBIDDEN",
      "You need editor or owner access to perform this action.",
    )
  }
  return access
}

/**
 * Owner-only actions (destructive, billing, settings that affect the whole
 * project). Editors are not allowed.
 */
export async function requireProjectOwner(
  userId: string,
  projectId: string,
): Promise<ProjectAccess> {
  const access = await assertProjectAccess(userId, projectId)
  if (access.role !== "owner") {
    throw new WorkspaceError(
      "FORBIDDEN",
      "Only the project owner can perform this action.",
    )
  }
  return access
}

export type { ProjectListItem }
