import { sendSimpleEmail } from "@/server/aws/ses"

import { wrapTransactionalEmailHtml } from "./email-html-layout"
import {
  resolveAlertsFromAddress,
  resolveAuthConfigurationSet,
  resolveAuthFromAddress,
  resolveNotificationsConfigurationSet,
  resolveReplyToAddresses,
} from "./mail-config"

type MailPayload = {
  to: string[]
  subject: string
  textBody: string
  /** Inner HTML only — wrapped with shared shell + `/logo.png` via `wrapTransactionalEmailHtml`. */
  htmlBody?: string
}

/**
 * Password reset, future magic links / OTP — `auth-emails` configuration set when configured.
 */
export async function sendAuthTransactionalEmail(payload: MailPayload): Promise<void> {
  const replyTo = resolveReplyToAddresses()
  const configurationSetName = resolveAuthConfigurationSet()
  await sendSimpleEmail({
    from: resolveAuthFromAddress(),
    to: payload.to,
    subject: payload.subject,
    textBody: payload.textBody,
    ...(payload.htmlBody
      ? { htmlBody: wrapTransactionalEmailHtml(payload.htmlBody) }
      : {}),
    ...(replyTo ? { replyTo } : {}),
    ...(configurationSetName ? { configurationSetName } : {}),
  })
}

/**
 * Product and internal notifications — `notifications` configuration set when configured.
 */
export async function sendNotificationEmail(payload: MailPayload): Promise<void> {
  const replyTo = resolveReplyToAddresses()
  const configurationSetName = resolveNotificationsConfigurationSet()
  await sendSimpleEmail({
    from: resolveAlertsFromAddress(),
    to: payload.to,
    subject: payload.subject,
    textBody: payload.textBody,
    ...(payload.htmlBody
      ? { htmlBody: wrapTransactionalEmailHtml(payload.htmlBody) }
      : {}),
    ...(replyTo ? { replyTo } : {}),
    ...(configurationSetName ? { configurationSetName } : {}),
  })
}
