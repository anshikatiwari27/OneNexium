/**
 * Outbound email when someone is invited to a project (Settings → Team, project share dialog, etc.).
 * Uses the same SES path as other user-facing transactional mail (`sendAuthTransactionalEmail`).
 */
import { APP_NAME } from "@/shared/lib/brand"
import { env } from "@/shared/lib/env"
import { sendAuthTransactionalEmail } from "@/server/mail"
import { buildTeamProjectInviteEmailFragment } from "@/server/mail/transactional-email-templates"

export type TeamInviteMailInput = {
  toEmail: string
  inviterDisplayName: string
  projectName: string
  role: "editor" | "viewer"
}

/**
 * Sends the invite email. Failures are logged only — the `team_invites` row is already committed.
 */
export async function sendTeamProjectInviteEmail(input: TeamInviteMailInput): Promise<void> {
  const site = env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "")
  const workspaceUrl = `${site}/app`
  const appName = env.NEXT_PUBLIC_APP_NAME ?? APP_NAME
  const roleLabel = input.role === "editor" ? "Editor" : "Viewer"

  const subject = `${input.inviterDisplayName} invited you to ${input.projectName}`

  const textBody = [
    `${input.inviterDisplayName} invited you to collaborate on "${input.projectName}" on ${appName}.`,
    "",
    `Role: ${roleLabel}`,
    "",
    `Sign in with ${input.toEmail} and open your workspace to accept or decline the invitation:`,
    workspaceUrl,
    "",
    `If you were not expecting this, you can ignore this email.`,
  ].join("\n")

  const htmlBody = buildTeamProjectInviteEmailFragment({
    appName,
    inviterDisplayName: input.inviterDisplayName,
    projectName: input.projectName,
    role: input.role,
    workspaceUrl,
    recipientEmail: input.toEmail,
  })

  await sendAuthTransactionalEmail({
    to: [input.toEmail],
    subject,
    textBody,
    htmlBody,
  })
}
