/**
 * Transactional mail defaults aligned with `docs/SES_MAIL_SYSTEM.md`
 * and the Onenexium SES reference (domain `onenexium.ai`, ap-south-1).
 * Runtime values come from env (including AWS Secrets Manager bootstrap).
 */

const DEFAULT_FROM_AUTH = "no-reply@onenexium.ai"
const DEFAULT_FROM_ALERTS = "alerts@onenexium.ai"
const DEFAULT_REPLY_TO = "support@onenexium.ai"

function trimEnv(key: string): string | undefined {
  const v = process.env[key]?.trim()
  return v || undefined
}

/** Auth-related transactional mail (password reset, future OTP, etc.). */
export function resolveAuthFromAddress(): string {
  return (
    trimEnv("EMAIL_FROM_AUTH") ??
    trimEnv("AWS_SES_FROM") ??
    DEFAULT_FROM_AUTH
  )
}

/** Non-auth product / internal notifications. */
export function resolveAlertsFromAddress(): string {
  return trimEnv("EMAIL_FROM_ALERTS") ?? DEFAULT_FROM_ALERTS
}

export function resolveReplyToAddresses(): string[] | undefined {
  const single =
    trimEnv("EMAIL_REPLY_TO") ?? trimEnv("AWS_SES_REPLY_TO") ?? DEFAULT_REPLY_TO
  return single ? [single] : undefined
}

/** Prefer `SES_CONFIGURATION_SET_AUTH`; fall back to legacy `AWS_SES_CONFIGURATION_SET`. */
export function resolveAuthConfigurationSet(): string | undefined {
  return trimEnv("SES_CONFIGURATION_SET_AUTH") ?? trimEnv("AWS_SES_CONFIGURATION_SET")
}

/** Prefer `SES_CONFIGURATION_SET_NOTIFICATIONS`; fall back to legacy single set. */
export function resolveNotificationsConfigurationSet(): string | undefined {
  return (
    trimEnv("SES_CONFIGURATION_SET_NOTIFICATIONS") ??
    trimEnv("AWS_SES_CONFIGURATION_SET")
  )
}

/**
 * Internal / product notifications should not send unless an operator set a From identity
 * (legacy `AWS_SES_FROM` or explicit `EMAIL_FROM_ALERTS`).
 */
export function isNotificationMailExplicitlyConfigured(): boolean {
  return Boolean(trimEnv("EMAIL_FROM_ALERTS") || trimEnv("AWS_SES_FROM"))
}
