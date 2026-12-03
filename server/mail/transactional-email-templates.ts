/**
 * Purpose-built inner HTML for transactional mail — composed from
 * `transactional-email-blocks.ts` and wrapped by `wrapTransactionalEmailHtml`.
 */
import {
  emailDivider,
  emailExpiryCallout,
  emailFinePrint,
  emailHeading,
  emailHiddenPreheader,
  emailKicker,
  emailLead,
  emailMuted,
  emailParagraph,
  emailPrimaryCta,
} from "./transactional-email-blocks"

export function buildSignupVerificationEmailFragment(input: {
  displayName: string
  appName: string
  verifyUrl: string
}): string {
  const { displayName, appName, verifyUrl } = input
  return `
    ${emailHiddenPreheader(`Confirm your email to finish setting up your ${appName} account.`)}
    ${emailKicker("Account security")}
    ${emailHeading("Verify your email")}
    ${emailParagraph(`Hi ${displayName},`)}
    ${emailLead(`You're one step away from activating your ${appName} workspace. Confirm your email address and we'll secure your account.`)}
    ${emailPrimaryCta(verifyUrl, "Verify email address")}
    ${emailExpiryCallout("This secure link expires in 48 hours. If it stops working, request a new verification email from the sign-in page.")}
    ${emailDivider()}
    ${emailFinePrint("If you did not create this account, you can safely ignore this message — no changes will be made.")}
  `
}

export function buildPasswordResetEmailFragment(input: {
  appName: string
  resetUrl: string
}): string {
  const { appName, resetUrl } = input
  return `
    ${emailHiddenPreheader(`Reset your ${appName} password using the secure link inside.`)}
    ${emailKicker("Password reset")}
    ${emailHeading("Reset your password")}
    ${emailLead(`We received a request to reset the password for your ${appName} account.`)}
    ${emailParagraph("Choose a strong password you have not used elsewhere. This link is single-use and time-limited.")}
    ${emailPrimaryCta(resetUrl, "Create new password")}
    ${emailExpiryCallout("For your security, this link expires in 1 hour.")}
    ${emailDivider()}
    ${emailFinePrint("If you did not request a password reset, you can ignore this email — your password will stay the same.")}
  `
}

export function buildTeamProjectInviteEmailFragment(input: {
  appName: string
  inviterDisplayName: string
  projectName: string
  role: "editor" | "viewer"
  workspaceUrl: string
  recipientEmail: string
}): string {
  const roleLabel = input.role === "editor" ? "Editor" : "Viewer"
  const roleArticle = input.role === "editor" ? "an" : "a"
  return `
    ${emailHiddenPreheader(
      `${input.inviterDisplayName} added you to ${input.projectName} on ${input.appName}.`,
    )}
    ${emailKicker("Workspace")}
    ${emailHeading("You're invited to a project")}
    ${emailParagraph(
      `${input.inviterDisplayName} invited you to collaborate on "${input.projectName}" on ${input.appName}.`,
    )}
    ${emailLead(
      `You'll join as ${roleArticle} ${roleLabel} — you can review the invitation after you sign in.`,
    )}
    ${emailPrimaryCta(input.workspaceUrl, "Open workspace")}
    ${emailExpiryCallout(
      `Use the same email address this message was sent to (${input.recipientEmail}) when you sign in so we can match your account to this invite.`,
    )}
    ${emailDivider()}
    ${emailFinePrint(
      "If you do not know this person or did not expect an invitation, you can ignore this email.",
    )}
  `
}

export function buildSesSmokeTestEmailFragment(isoTimestamp: string): string {
  return `
    ${emailHiddenPreheader("Amazon SES connectivity test — OneNexium transactional mail.")}
    ${emailKicker("Infrastructure")}
    ${emailHeading("SES delivery check")}
    ${emailParagraph(`This message was sent from scripts/send-test-email.ts at ${isoTimestamp}.`)}
    ${emailMuted("If you received it, Amazon SES and the transactional layout are configured correctly.")}
  `
}
