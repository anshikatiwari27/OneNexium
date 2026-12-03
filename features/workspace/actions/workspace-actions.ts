"use server"

import * as aiChat from "@/server/workspace/ai-chat"
import { isWorkspaceError } from "@/server/workspace/errors"
import * as messages from "@/server/workspace/messages"
import * as projects from "@/server/workspace/projects"
import { requireUserId } from "@/server/workspace/session"
import * as team from "@/server/workspace/team"
import * as profileAvatar from "@/server/workspace/profile-avatar"
import { changePasswordSchema } from "@/features/auth/lib/auth-schemas"
import { resendSignupVerificationForUserId } from "@/server/auth/email-verification"
import * as accountDeletion from "@/server/workspace/account-deletion"
import { changePasswordForUser } from "@/server/workspace/account-security"
import * as userProfile from "@/server/workspace/user-profile"
import type { ProfileSettingsDTO } from "@/server/workspace/user-profile"
import * as workspaces from "@/server/workspace/workspaces"

type Ok<T> = { ok: true; data: T }
type Err = { ok: false; error: string }

function fail(e: unknown): Err {
  if (isWorkspaceError(e)) {
    return { ok: false, error: e.message }
  }
  if (e instanceof Error && e.message.includes("DATABASE_URL")) {
    return { ok: false, error: "Database is not configured." }
  }
  return { ok: false, error: e instanceof Error ? e.message : "Something went wrong" }
}

export async function listProjectsPageAction(
  input: projects.ProjectListQuery,
): Promise<Ok<projects.ProjectListPage> | Err> {
  try {
    const userId = await requireUserId()
    const data = await projects.listProjectsPageForUser(userId, input)
    return { ok: true, data }
  } catch (e) {
    return fail(e)
  }
}

export async function getProjectWorkspaceRollupAction(): Promise<
  Ok<{ total: number; sharedWithYou: number }> | Err
> {
  try {
    const userId = await requireUserId()
    const data = await projects.getProjectWorkspaceRollup(userId)
    return { ok: true, data }
  } catch (e) {
    return fail(e)
  }
}

export async function listOwnedProjectsPageAction(input: {
  cursor?: string | null
  limit?: number
}): Promise<Ok<projects.ProjectListPage> | Err> {
  try {
    const userId = await requireUserId()
    const data = await projects.listOwnedProjectsPageForUser(userId, input)
    return { ok: true, data }
  } catch (e) {
    return fail(e)
  }
}

export async function listInviteEligibleProjectsPageAction(input: {
  cursor?: string | null
  limit?: number
}): Promise<Ok<projects.ProjectListPage> | Err> {
  try {
    const userId = await requireUserId()
    const data = await projects.listInviteEligibleProjectsPageForUser(userId, input)
    return { ok: true, data }
  } catch (e) {
    return fail(e)
  }
}

export async function getProjectAction(
  projectId: string,
): Promise<Ok<projects.ProjectListItem> | Err> {
  try {
    const userId = await requireUserId()
    const data = await projects.getProjectForUser(userId, projectId)
    if (!data) {
      return { ok: false, error: "Project not found" }
    }
    return { ok: true, data }
  } catch (e) {
    return fail(e)
  }
}

export async function createProjectAction(input: {
  name: string
  description: string
  prompt: string
  visibility: "public" | "private"
  templateId?: string | null
}): Promise<Ok<string> | Err> {
  try {
    const userId = await requireUserId()
    const id = await projects.createProject(userId, input)
    return { ok: true, data: id }
  } catch (e) {
    return fail(e)
  }
}

export async function renameProjectAction(
  projectId: string,
  name: string,
): Promise<Ok<void> | Err> {
  try {
    const userId = await requireUserId()
    await projects.renameProject(userId, projectId, name)
    return { ok: true, data: undefined }
  } catch (e) {
    return fail(e)
  }
}

export async function deleteProjectAction(projectId: string): Promise<Ok<void> | Err> {
  try {
    const userId = await requireUserId()
    await projects.deleteProject(userId, projectId)
    return { ok: true, data: undefined }
  } catch (e) {
    return fail(e)
  }
}

export async function listProjectMessagesAction(
  projectId: string,
  cursor?: string | null,
  limit?: number,
): Promise<Ok<messages.ProjectMessagePage> | Err> {
  try {
    const userId = await requireUserId()
    const data = await messages.listProjectMessages(userId, projectId, {
      ...(cursor !== undefined ? { cursor: cursor ?? null } : {}),
      ...(limit !== undefined ? { limit } : {}),
    })
    return { ok: true, data }
  } catch (e) {
    return fail(e)
  }
}

export async function sendProjectMessageAction(
  projectId: string,
  content: string,
): Promise<Ok<void> | Err> {
  try {
    const userId = await requireUserId()
    await messages.sendProjectMessage(userId, projectId, content)
    return { ok: true, data: undefined }
  } catch (e) {
    return fail(e)
  }
}

export async function getOrCreateAiChatAction(): Promise<Ok<string> | Err> {
  try {
    const userId = await requireUserId()
    const id = await aiChat.getOrCreateAiChat(userId)
    return { ok: true, data: id }
  } catch (e) {
    return fail(e)
  }
}

export async function listAiChatMessagesAction(
  chatId: string,
  cursor?: string | null,
  limit?: number,
): Promise<Ok<aiChat.AiChatMessagePage> | Err> {
  try {
    const userId = await requireUserId()
    const data = await aiChat.listAiChatMessages(userId, chatId, {
      ...(cursor !== undefined ? { cursor: cursor ?? null } : {}),
      ...(limit !== undefined ? { limit } : {}),
    })
    return { ok: true, data }
  } catch (e) {
    return fail(e)
  }
}

export async function clearAiChatAction(chatId: string): Promise<Ok<void> | Err> {
  try {
    const userId = await requireUserId()
    await aiChat.clearAiChat(userId, chatId)
    return { ok: true, data: undefined }
  } catch (e) {
    return fail(e)
  }
}

export async function listTeamAction(projectId: string): Promise<Ok<team.TeamListResult> | Err> {
  try {
    const userId = await requireUserId()
    const data = await team.listTeamMembers(userId, projectId)
    return { ok: true, data }
  } catch (e) {
    return fail(e)
  }
}

export async function listPendingInvitesAction(
  projectId: string,
): Promise<Ok<team.PendingInviteDTO[]> | Err> {
  try {
    const userId = await requireUserId()
    const data = await team.listPendingInvitesForProject(userId, projectId)
    return { ok: true, data }
  } catch (e) {
    return fail(e)
  }
}

export async function listMyInvitesAction(): Promise<Ok<team.MyInviteDTO[]> | Err> {
  try {
    const userId = await requireUserId()
    const data = await team.listMyPendingInvites(userId)
    return { ok: true, data }
  } catch (e) {
    return fail(e)
  }
}

export async function listOutgoingPendingInvitesAction(): Promise<
  Ok<team.OutgoingTeamInviteDTO[]> | Err
> {
  try {
    const userId = await requireUserId()
    const data = await team.listOutgoingPendingInvitesForUser(userId)
    return { ok: true, data }
  } catch (e) {
    return fail(e)
  }
}

export async function getTeamManagementBundleAction(
  projectId: string,
): Promise<
  Ok<{ team: team.TeamListResult; pending: team.PendingInviteDTO[] }> | Err
> {
  try {
    const userId = await requireUserId()
    const [teamData, pending] = await Promise.all([
      team.listTeamMembers(userId, projectId),
      team.listPendingInvitesForProject(userId, projectId),
    ])
    return { ok: true, data: { team: teamData, pending } }
  } catch (e) {
    return fail(e)
  }
}

export async function inviteByEmailAction(input: {
  projectId: string
  email: string
  role: "editor" | "viewer"
}): Promise<Ok<void> | Err> {
  try {
    const userId = await requireUserId()
    await team.inviteByEmail(userId, input.projectId, input.email, input.role)
    return { ok: true, data: undefined }
  } catch (e) {
    return fail(e)
  }
}

export async function cancelTeamInviteAction(inviteId: string): Promise<Ok<void> | Err> {
  try {
    const userId = await requireUserId()
    await team.cancelInvite(userId, inviteId)
    return { ok: true, data: undefined }
  } catch (e) {
    return fail(e)
  }
}

export async function removeTeamMemberAction(input: {
  projectId: string
  memberRowId: string
}): Promise<Ok<void> | Err> {
  try {
    const userId = await requireUserId()
    await team.removeTeamMember(userId, input.projectId, input.memberRowId)
    return { ok: true, data: undefined }
  } catch (e) {
    return fail(e)
  }
}

export async function updateTeamMemberRoleAction(input: {
  memberRowId: string
  role: "editor" | "viewer"
}): Promise<Ok<void> | Err> {
  try {
    const userId = await requireUserId()
    await team.updateMemberRole(userId, input.memberRowId, input.role)
    return { ok: true, data: undefined }
  } catch (e) {
    return fail(e)
  }
}

export async function acceptTeamInviteAction(inviteId: string): Promise<Ok<string> | Err> {
  try {
    const userId = await requireUserId()
    const projectId = await team.acceptInvite(userId, inviteId)
    return { ok: true, data: projectId }
  } catch (e) {
    return fail(e)
  }
}

export async function declineTeamInviteAction(inviteId: string): Promise<Ok<void> | Err> {
  try {
    const userId = await requireUserId()
    await team.declineInvite(userId, inviteId)
    return { ok: true, data: undefined }
  } catch (e) {
    return fail(e)
  }
}

export async function getMyProfileSettingsAction(): Promise<
  Ok<ProfileSettingsDTO | null> | Err
> {
  try {
    const userId = await requireUserId()
    const data = await userProfile.getProfileSettingsForUser(userId)
    return { ok: true, data }
  } catch (e) {
    return fail(e)
  }
}

export async function resendMyEmailVerificationAction(): Promise<Ok<void> | Err> {
  try {
    const userId = await requireUserId()
    const outcome = await resendSignupVerificationForUserId(userId)
    if (outcome === "sent") return { ok: true, data: undefined }
    if (outcome === "already_verified") {
      return { ok: false, error: "Your email is already verified." }
    }
    if (outcome === "not_credentials") {
      return {
        ok: false,
        error: "Verification emails apply to email-and-password sign-in only.",
      }
    }
    return { ok: false, error: "We could not find your account." }
  } catch (e) {
    return fail(e)
  }
}

export async function getWorkspaceUserAction(): Promise<
  Ok<{
    id: string
    name: string
    email: string
    hasCompletedOnboarding: boolean
  } | null>
  | Err
> {
  try {
    const userId = await requireUserId()
    const row = await userProfile.getUserProfileRow(userId)
    if (!row) {
      return { ok: true, data: null }
    }
    return {
      ok: true,
      data: {
        id: row.id,
        name: row.name ?? "",
        email: row.email,
        hasCompletedOnboarding: row.hasCompletedOnboarding,
      },
    }
  } catch (e) {
    return fail(e)
  }
}

export async function completeOnboardingAction(input: {
  displayName: string
  role: string
  goal: string
  businessName?: string | undefined
  industry?: string | undefined
  description?: string | undefined
  brandColor?: string | undefined
  fontStyle?: string | undefined
}): Promise<Ok<void> | Err> {
  try {
    const userId = await requireUserId()
    await userProfile.completeOnboarding(userId, {
      displayName: input.displayName,
      role: input.role,
      goal: input.goal,
    })
    // Create (or update) the user's primary workspace with the business
    // details they just filled in.  Done in the same action so a partial
    // failure leaves the account either fully onboarded or unchanged.
    if (input.businessName?.trim()) {
      await workspaces.completeBusinessOnboarding(userId, {
        name: input.businessName,
        industry: input.industry ?? null,
        description: input.description ?? null,
        brandColor: input.brandColor ?? null,
        fontStyle: input.fontStyle ?? null,
      })
    }
    return { ok: true, data: undefined }
  } catch (e) {
    return fail(e)
  }
}

export async function updateProfileNameAction(name: string): Promise<Ok<void> | Err> {
  try {
    const userId = await requireUserId()
    await userProfile.updateDisplayName(userId, name)
    return { ok: true, data: undefined }
  } catch (e) {
    return fail(e)
  }
}

export async function updateProfilePhotoAction(
  formData: FormData,
): Promise<Ok<{ imageUrl: string }> | Err> {
  try {
    const userId = await requireUserId()
    const file = formData.get("file")
    if (!file || !(file instanceof File)) {
      return { ok: false, error: "No file uploaded." }
    }
    const imageUrl = await profileAvatar.uploadProfileAvatarFromFile(
      userId,
      file,
    )
    return { ok: true, data: { imageUrl } }
  } catch (e) {
    return fail(e)
  }
}

export async function removeProfilePhotoAction(): Promise<Ok<void> | Err> {
  try {
    const userId = await requireUserId()
    await profileAvatar.removeUserProfileAvatar(userId)
    return { ok: true, data: undefined }
  } catch (e) {
    return fail(e)
  }
}

export async function getAccountDeletionSummaryAction(): Promise<
  Ok<accountDeletion.AccountDeletionImpact> | Err
> {
  try {
    const userId = await requireUserId()
    const data = await accountDeletion.getAccountDeletionImpact(userId)
    return { ok: true, data }
  } catch (e) {
    return fail(e)
  }
}

export async function changePasswordAction(input: {
  currentPassword: string
  newPassword: string
  confirmNewPassword: string
}): Promise<Ok<void> | Err> {
  try {
    const userId = await requireUserId()
    const parsed = changePasswordSchema.safeParse(input)
    if (!parsed.success) {
      return {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Invalid password fields",
      }
    }
    await changePasswordForUser(userId, {
      currentPassword: parsed.data.currentPassword,
      newPassword: parsed.data.newPassword,
    })
    return { ok: true, data: undefined }
  } catch (e) {
    return fail(e)
  }
}

/**
 * Permanently deletes the signed-in user and cascaded workspace data.
 * Requires typing `DELETE` so accidental clicks cannot wipe an account.
 */
export async function deleteAccountAction(confirmationPhrase: string): Promise<Ok<void> | Err> {
  try {
    const trimmed = confirmationPhrase.trim()
    if (trimmed !== "DELETE") {
      return {
        ok: false,
        error:
          "Type DELETE in capital letters to confirm. This permanently removes your account and related data.",
      }
    }
    const userId = await requireUserId()
    await userProfile.deleteUserAccount(userId)
    return { ok: true, data: undefined }
  } catch (e) {
    return fail(e)
  }
}
