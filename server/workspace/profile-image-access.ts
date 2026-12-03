import { eq } from "drizzle-orm"

import { getDb } from "@/server/db/client"
import { projects, teamMembers } from "@/server/db/schema"

/**
 * Project IDs the user can access (owned or via team_members).
 */
async function projectIdsForUser(userId: string): Promise<Set<string>> {
  const db = getDb()
  const [owned, shared] = await Promise.all([
    db.select({ id: projects.id }).from(projects).where(eq(projects.userId, userId)),
    db
      .select({ id: teamMembers.projectId })
      .from(teamMembers)
      .where(eq(teamMembers.userId, userId)),
  ])
  return new Set([
    ...owned.map((r) => r.id),
    ...shared.map((r) => r.id),
  ])
}

/**
 * Whether the signed-in user may load another user's profile photo
 * (self, or any user who shares at least one workspace project).
 */
export async function canViewUserProfileImage(
  viewerId: string,
  subjectUserId: string,
): Promise<boolean> {
  if (viewerId === subjectUserId) return true
  const viewerProjects = await projectIdsForUser(viewerId)
  if (viewerProjects.size === 0) return false
  const subjectProjects = await projectIdsForUser(subjectUserId)
  for (const id of subjectProjects) {
    if (viewerProjects.has(id)) return true
  }
  return false
}
