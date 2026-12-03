import { and, desc, eq, inArray } from "drizzle-orm"

import { getDb } from "@/server/db/client"
import { projects, teamInvites, teamMembers, users } from "@/server/db/schema"

import { WorkspaceError } from "./errors"
import { resolveProfileImageForClient } from "@/server/workspace/profile-avatar"

import { assertProjectAccess, canManageTeam, listInviteEligibleProjectIdsForUser } from "./projects"
import { sendTeamProjectInviteEmail } from "./team-invite-mail"

export type TeamOwnerDTO = {
  _id: string
  name: string
  email: string
  avatarUrl?: string | null
}

export type TeamMemberDTO = {
  _id: string
  userId: string
  name: string
  email: string
  avatarUrl?: string | null
  role: "editor" | "viewer"
}

export type TeamListResult = {
  owner: TeamOwnerDTO | null
  members: TeamMemberDTO[]
  isOwner: boolean
  currentUserRole: "owner" | "editor" | "viewer"
}

export async function listTeamMembers(
  userId: string,
  projectId: string,
): Promise<TeamListResult> {
  const { project, role: myRole } = await assertProjectAccess(userId, projectId)
  const db = getDb()

  const [ownerRows, memberRows] = await Promise.all([
    db.select().from(users).where(eq(users.id, project.userId)).limit(1),
    db
      .select({
        member: teamMembers,
        u: users,
      })
      .from(teamMembers)
      .innerJoin(users, eq(teamMembers.userId, users.id))
      .where(eq(teamMembers.projectId, projectId)),
  ])
  const ownerUser = ownerRows[0]

  const members: TeamMemberDTO[] = memberRows.map((r) => ({
    _id: r.member.id,
    userId: r.member.userId,
    name: r.u.name ?? "Unknown",
    email: r.u.email,
    avatarUrl: resolveProfileImageForClient(r.member.userId, r.u.image),
    role: r.member.role === "editor" ? "editor" : "viewer",
  }))

  const owner: TeamOwnerDTO | null = ownerUser
    ? {
        _id: ownerUser.id,
        name: ownerUser.name ?? "Unknown",
        email: ownerUser.email,
        avatarUrl: resolveProfileImageForClient(ownerUser.id, ownerUser.image),
      }
    : null

  return {
    owner,
    members,
    isOwner: myRole === "owner",
    currentUserRole: myRole,
  }
}

export type PendingInviteDTO = {
  _id: string
  email: string
  role: "editor" | "viewer"
  /** User who created or last re-sent the invite — for client-side cancel affordance. */
  invitedBy: string
}

export async function listPendingInvitesForProject(
  userId: string,
  projectId: string,
): Promise<PendingInviteDTO[]> {
  const { role } = await assertProjectAccess(userId, projectId)
  if (!canManageTeam(role)) {
    return []
  }

  const db = getDb()
  const rows = await db
    .select()
    .from(teamInvites)
    .where(
      and(eq(teamInvites.projectId, projectId), eq(teamInvites.status, "pending")),
    )
    .orderBy(desc(teamInvites.invitedAt))

  return rows.map((r) => ({
    _id: r.id,
    email: r.email,
    role: r.role === "editor" ? "editor" : "viewer",
    invitedBy: r.invitedBy,
  }))
}

export type MyInviteDTO = PendingInviteDTO & {
  projectId: string
  projectName: string
  inviterName: string
}

/** Pending invites on projects the current user may manage (owner or editor). */
export type OutgoingTeamInviteDTO = {
  _id: string
  projectId: string
  projectName: string
  email: string
  role: "editor" | "viewer"
  invitedAt: string
  invitedBy: string
  inviterName: string
}

export async function listOutgoingPendingInvitesForUser(
  userId: string,
): Promise<OutgoingTeamInviteDTO[]> {
  const projectIds = await listInviteEligibleProjectIdsForUser(userId)
  if (projectIds.length === 0) return []

  const db = getDb()
  const rows = await db
    .select({
      invite: teamInvites,
      projectName: projects.name,
      inviterName: users.name,
    })
    .from(teamInvites)
    .innerJoin(projects, eq(teamInvites.projectId, projects.id))
    .innerJoin(users, eq(teamInvites.invitedBy, users.id))
    .where(
      and(inArray(teamInvites.projectId, projectIds), eq(teamInvites.status, "pending")),
    )
    .orderBy(desc(teamInvites.invitedAt))

  return rows.map((r) => ({
    _id: r.invite.id,
    projectId: r.invite.projectId,
    projectName: r.projectName ?? "Project",
    email: r.invite.email,
    role: r.invite.role === "editor" ? "editor" : "viewer",
    invitedAt: r.invite.invitedAt.toISOString(),
    invitedBy: r.invite.invitedBy,
    inviterName: r.inviterName?.trim() || "Teammate",
  }))
}

export async function listMyPendingInvites(userId: string): Promise<MyInviteDTO[]> {
  const db = getDb()
  const userRows = await db.select().from(users).where(eq(users.id, userId)).limit(1)
  const me = userRows[0]
  if (!me?.email) return []

  const emailLower = me.email.toLowerCase()
  const rows = await db
    .select({
      invite: teamInvites,
      projectName: projects.name,
      inviterName: users.name,
    })
    .from(teamInvites)
    .innerJoin(projects, eq(teamInvites.projectId, projects.id))
    .innerJoin(users, eq(teamInvites.invitedBy, users.id))
    .where(
      and(
        eq(teamInvites.status, "pending"),
        eq(teamInvites.email, emailLower),
      ),
    )

  return rows.map((r) => ({
    _id: r.invite.id,
    email: r.invite.email,
    role: r.invite.role === "editor" ? "editor" : "viewer",
    invitedBy: r.invite.invitedBy,
    projectId: r.invite.projectId,
    projectName: r.projectName ?? "Unknown Project",
    inviterName: r.inviterName ?? "Someone",
  }))
}

export async function inviteByEmail(
  actorId: string,
  projectId: string,
  email: string,
  role: "editor" | "viewer",
): Promise<void> {
  const { role: myRole } = await assertProjectAccess(actorId, projectId)
  if (!canManageTeam(myRole)) {
    throw new WorkspaceError("FORBIDDEN", "Only the project owner or editors can invite members")
  }

  const db = getDb()
  const projectRows = await db
    .select({
      id: projects.id,
      userId: projects.userId,
      name: projects.name,
    })
    .from(projects)
    .where(eq(projects.id, projectId))
    .limit(1)
  const project = projectRows[0]
  if (!project) {
    throw new WorkspaceError("NOT_FOUND", "Project not found")
  }

  const normalized = email.trim().toLowerCase()
  if (!normalized.includes("@")) {
    throw new WorkspaceError("BAD_REQUEST", "Invalid email")
  }

  const actorRows = await db.select().from(users).where(eq(users.id, actorId)).limit(1)
  const actor = actorRows[0]
  if (actor?.email?.toLowerCase() === normalized) {
    throw new WorkspaceError("BAD_REQUEST", "You cannot invite yourself")
  }

  const ownerRows = await db.select().from(users).where(eq(users.id, project.userId)).limit(1)
  const owner = ownerRows[0]
  if (owner?.email?.toLowerCase() === normalized) {
    throw new WorkspaceError("CONFLICT", "This person is the project owner")
  }

  const targetUsers = await db
    .select()
    .from(users)
    .where(eq(users.email, normalized))
    .limit(1)
  const target = targetUsers[0]

  if (target) {
    if (target.id === project.userId) {
      throw new WorkspaceError("CONFLICT", "This person is the project owner")
    }
    const existingMember = await db
      .select()
      .from(teamMembers)
      .where(
        and(eq(teamMembers.projectId, projectId), eq(teamMembers.userId, target.id)),
      )
      .limit(1)
    if (existingMember[0]) {
      throw new WorkspaceError("CONFLICT", "This person is already a team member")
    }
  }

  const pending = await db
    .select()
    .from(teamInvites)
    .where(
      and(
        eq(teamInvites.projectId, projectId),
        eq(teamInvites.email, normalized),
        eq(teamInvites.status, "pending"),
      ),
    )
    .limit(1)

  if (pending[0]) {
    throw new WorkspaceError("CONFLICT", "This person already has a pending invite")
  }

  const existingAny = await db
    .select()
    .from(teamInvites)
    .where(and(eq(teamInvites.projectId, projectId), eq(teamInvites.email, normalized)))
    .limit(1)

  const inviterLabel =
    actor?.name?.trim() || actor?.email?.trim() || "A teammate"

  const deliverInviteEmail = async () => {
    try {
      await sendTeamProjectInviteEmail({
        toEmail: normalized,
        inviterDisplayName: inviterLabel,
        projectName: project.name,
        role,
      })
    } catch (err) {
      console.error("[workspace] team invite email failed (invite row saved):", err)
    }
  }

  if (existingAny[0]) {
    await db
      .update(teamInvites)
      .set({
        role,
        status: "pending",
        invitedAt: new Date(),
        invitedBy: actorId,
      })
      .where(eq(teamInvites.id, existingAny[0].id))
    await deliverInviteEmail()
    return
  }

  await db.insert(teamInvites).values({
    projectId,
    email: normalized,
    role,
    invitedBy: actorId,
    status: "pending",
    invitedAt: new Date(),
  })

  await deliverInviteEmail()
}

export async function cancelInvite(actorId: string, inviteId: string): Promise<void> {
  const db = getDb()
  const invRows = await db.select().from(teamInvites).where(eq(teamInvites.id, inviteId)).limit(1)
  const invite = invRows[0]
  if (!invite) {
    throw new WorkspaceError("NOT_FOUND", "Invite not found")
  }

  const { role } = await assertProjectAccess(actorId, invite.projectId)
  if (!canManageTeam(role)) {
    throw new WorkspaceError(
      "FORBIDDEN",
      "Only the project owner or editors can cancel team invites",
    )
  }

  await db.delete(teamInvites).where(eq(teamInvites.id, inviteId))
}

export async function removeTeamMember(
  actorId: string,
  projectId: string,
  memberRowId: string,
): Promise<void> {
  const db = getDb()
  const memRows = await db.select().from(teamMembers).where(eq(teamMembers.id, memberRowId)).limit(1)
  const member = memRows[0]
  if (!member || member.projectId !== projectId) {
    throw new WorkspaceError("NOT_FOUND", "Member not found")
  }

  const projectRows = await db
    .select({ userId: projects.userId })
    .from(projects)
    .where(eq(projects.id, projectId))
    .limit(1)
  const project = projectRows[0]
  if (!project) {
    throw new WorkspaceError("NOT_FOUND", "Project not found")
  }

  const isOwner = project.userId === actorId
  const isSelf = member.userId === actorId
  if (!isOwner && !isSelf) {
    throw new WorkspaceError("FORBIDDEN", "Only the project owner can remove members")
  }

  await db.delete(teamMembers).where(eq(teamMembers.id, memberRowId))
}

export async function updateMemberRole(
  actorId: string,
  memberRowId: string,
  role: "editor" | "viewer",
): Promise<void> {
  const db = getDb()
  const memRows = await db.select().from(teamMembers).where(eq(teamMembers.id, memberRowId)).limit(1)
  const member = memRows[0]
  if (!member) {
    throw new WorkspaceError("NOT_FOUND", "Member not found")
  }

  const projectRows = await db
    .select({ userId: projects.userId })
    .from(projects)
    .where(eq(projects.id, member.projectId))
    .limit(1)
  const project = projectRows[0]
  if (!project) {
    throw new WorkspaceError("NOT_FOUND", "Project not found")
  }

  if (project.userId !== actorId) {
    throw new WorkspaceError("FORBIDDEN", "Only the project owner can change roles")
  }

  await db.update(teamMembers).set({ role }).where(eq(teamMembers.id, memberRowId))
}

export async function acceptInvite(userId: string, inviteId: string): Promise<string> {
  const db = getDb()
  const userRows = await db.select().from(users).where(eq(users.id, userId)).limit(1)
  const me = userRows[0]
  if (!me?.email) {
    throw new WorkspaceError("BAD_REQUEST", "Your account needs an email to accept invites")
  }

  const invRows = await db.select().from(teamInvites).where(eq(teamInvites.id, inviteId)).limit(1)
  const invite = invRows[0]
  if (!invite) {
    throw new WorkspaceError("NOT_FOUND", "Invite not found")
  }
  if (invite.status !== "pending") {
    throw new WorkspaceError("BAD_REQUEST", "This invite is no longer pending")
  }
  if (me.email.toLowerCase() !== invite.email.toLowerCase()) {
    throw new WorkspaceError("FORBIDDEN", "This invite is for a different email address")
  }

  const existingMember = await db
    .select()
    .from(teamMembers)
    .where(
      and(eq(teamMembers.projectId, invite.projectId), eq(teamMembers.userId, userId)),
    )
    .limit(1)
  if (existingMember[0]) {
    await db
      .update(teamInvites)
      .set({ status: "accepted" })
      .where(eq(teamInvites.id, inviteId))
    return invite.projectId
  }

  await db.insert(teamMembers).values({
    projectId: invite.projectId,
    userId,
    role: invite.role,
    invitedBy: invite.invitedBy,
    joinedAt: new Date(),
  })

  await db
    .update(teamInvites)
    .set({ status: "accepted" })
    .where(eq(teamInvites.id, inviteId))

  return invite.projectId
}

export async function declineInvite(userId: string, inviteId: string): Promise<void> {
  const db = getDb()
  const userRows = await db.select().from(users).where(eq(users.id, userId)).limit(1)
  const me = userRows[0]
  if (!me?.email) {
    throw new WorkspaceError("BAD_REQUEST", "Your account needs an email")
  }

  const invRows = await db.select().from(teamInvites).where(eq(teamInvites.id, inviteId)).limit(1)
  const invite = invRows[0]
  if (!invite) {
    throw new WorkspaceError("NOT_FOUND", "Invite not found")
  }
  if (invite.status !== "pending") {
    throw new WorkspaceError("BAD_REQUEST", "This invite is no longer pending")
  }
  if (me.email.toLowerCase() !== invite.email.toLowerCase()) {
    throw new WorkspaceError("FORBIDDEN", "This invite is for a different email address")
  }

  await db
    .update(teamInvites)
    .set({ status: "declined" })
    .where(eq(teamInvites.id, inviteId))
}
