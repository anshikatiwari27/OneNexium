import { and, count, eq } from "drizzle-orm"

import { getDb } from "@/server/db/client"
import { projects, teamInvites, teamMembers } from "@/server/db/schema"

/** Counts shown before permanent account deletion (informational). */
export type AccountDeletionImpact = {
  ownedProjectCount: number
  teamMembershipCount: number
  pendingInvitesSentCount: number
}

export async function getAccountDeletionImpact(userId: string): Promise<AccountDeletionImpact> {
  const db = getDb()

  const [owned, memberships, invites] = await Promise.all([
    db
      .select({ n: count() })
      .from(projects)
      .where(eq(projects.userId, userId)),
    db
      .select({ n: count() })
      .from(teamMembers)
      .where(eq(teamMembers.userId, userId)),
    db
      .select({ n: count() })
      .from(teamInvites)
      .where(
        and(eq(teamInvites.invitedBy, userId), eq(teamInvites.status, "pending")),
      ),
  ])

  return {
    ownedProjectCount: Number(owned[0]?.n ?? 0),
    teamMembershipCount: Number(memberships[0]?.n ?? 0),
    pendingInvitesSentCount: Number(invites[0]?.n ?? 0),
  }
}
