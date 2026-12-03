import crypto from "crypto"
import { eq } from "drizzle-orm"

import { getDb } from "@/server/db/client"
import { users } from "@/server/db/schema"
import {
  buildSignupVerificationEmailFragment,
  sendAuthTransactionalEmail,
} from "@/server/mail"
import { env } from "@/shared/lib/env"

const VERIFICATION_TTL_MS = 48 * 60 * 60 * 1000

function hashToken(raw: string): string {
  return crypto.createHash("sha256").update(raw).digest("hex")
}

/**
 * Stores a fresh verification token and sends the SES message (auth configuration set).
 */
export async function sendSignupVerificationEmail(input: {
  userId: string
  email: string
  displayName: string
}): Promise<void> {
  const rawToken = crypto.randomBytes(32).toString("hex")
  const hashed = hashToken(rawToken)
  const expires = new Date(Date.now() + VERIFICATION_TTL_MS)

  await getDb()
    .update(users)
    .set({
      emailVerificationToken: hashed,
      emailVerificationExpires: expires,
      updatedAt: new Date(),
    })
    .where(eq(users.id, input.userId))

  const verifyUrl = `${env.NEXT_PUBLIC_SITE_URL}/verify-email?token=${encodeURIComponent(rawToken)}`
  const appName = env.NEXT_PUBLIC_APP_NAME

  await sendAuthTransactionalEmail({
    to: [input.email],
    subject: `Verify your ${appName} email`,
    textBody: `Hi ${input.displayName},\n\nPlease verify your email address to finish setting up your account:\n\n${verifyUrl}\n\nThis link expires in 48 hours.\n\nIf you did not create an account, you can ignore this message.`,
    htmlBody: buildSignupVerificationEmailFragment({
      displayName: input.displayName,
      appName,
      verifyUrl,
    }),
  })
}

export type VerifyEmailResult =
  | { ok: true }
  | { ok: false; error: "invalid_or_expired" | "already_verified" }

/**
 * Marks the user verified when the raw token matches a non-expired row.
 */
export async function verifyEmailWithRawToken(rawToken: string): Promise<VerifyEmailResult> {
  const trimmed = rawToken?.trim()
  if (!trimmed) return { ok: false, error: "invalid_or_expired" }

  const hashed = hashToken(trimmed)
  const rows = await getDb()
    .select()
    .from(users)
    .where(eq(users.emailVerificationToken, hashed))
    .limit(1)
  const user = rows[0]

  if (!user?.emailVerificationExpires) {
    return { ok: false, error: "invalid_or_expired" }
  }
  if (user.emailVerificationExpires < new Date()) {
    return { ok: false, error: "invalid_or_expired" }
  }
  if (user.emailVerifiedAt) {
    return { ok: false, error: "already_verified" }
  }

  await getDb()
    .update(users)
    .set({
      emailVerifiedAt: new Date(),
      emailVerificationToken: null,
      emailVerificationExpires: null,
      updatedAt: new Date(),
    })
    .where(eq(users.id, user.id))

  return { ok: true }
}

/**
 * Re-issue verification email for an unverified credentials account (anti-enumeration: no-op if not applicable).
 */
export async function resendSignupVerificationEmail(email: string): Promise<void> {
  const normalized = email.trim().toLowerCase()
  if (!normalized) return

  const rows = await getDb().select().from(users).where(eq(users.email, normalized)).limit(1)
  const user = rows[0]
  if (!user?.passwordHash) return
  if (user.emailVerifiedAt) return

  const displayName = user.name?.trim() || normalized.split("@")[0] || "there"
  await sendSignupVerificationEmail({
    userId: user.id,
    email: user.email,
    displayName,
  })
}

export type ResendVerificationForUserIdResult =
  | "sent"
  | "not_found"
  | "not_credentials"
  | "already_verified"

/**
 * Logged-in flow: re-send signup verification for this user id only.
 * Skips silently for OAuth-only rows or already-verified accounts (no enumeration).
 */
export async function resendSignupVerificationForUserId(
  userId: string,
): Promise<ResendVerificationForUserIdResult> {
  const rows = await getDb().select().from(users).where(eq(users.id, userId)).limit(1)
  const user = rows[0]
  if (!user) return "not_found"
  if (!user.passwordHash) return "not_credentials"
  if (user.emailVerifiedAt) return "already_verified"

  const displayName =
    user.name?.trim() || user.email.split("@")[0]?.trim() || "there"
  await sendSignupVerificationEmail({
    userId: user.id,
    email: user.email,
    displayName,
  })
  return "sent"
}
