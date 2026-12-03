"use server"

import crypto from "crypto"
import { eq } from "drizzle-orm"

import { getDb } from "@/server/db/client"
import { users } from "@/server/db/schema"
import {
  buildPasswordResetEmailFragment,
  sendAuthTransactionalEmail,
} from "@/server/mail"
import { getSiteOrigin } from "@/config/seo"
import { APP_NAME } from "@/shared/lib/brand"
import { hashPassword } from "@/server/auth/password"
import { missingDatabaseUrlMessage } from "@/features/auth/lib/database-config-hint"
import { getAuthEnvFlags } from "@/features/auth/lib/auth-env"
import { forgotPasswordSchema, resetPasswordSchema } from "@/features/auth/lib/auth-schemas"
import { bootstrapRuntimeSecretsSafe } from "@/server/secrets/bootstrap-runtime-env"

export type ActionState = { error?: string; ok?: boolean; message?: string }

/**
 * Request a password reset email.
 */
export async function forgotPasswordAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await bootstrapRuntimeSecretsSafe()

  const emailInput = formData.get("email")
  const parsed = forgotPasswordSchema.safeParse({ email: emailInput })

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid email" }
  }

  const email = parsed.data.email.toLowerCase()

  if (!getAuthEnvFlags().databaseReady) {
    return { error: missingDatabaseUrlMessage() }
  }

  try {
    const existing = await getDb().select().from(users).where(eq(users.email, email)).limit(1)
    const user = existing[0]

    // We return "ok" even if user doesn't exist for security (avoid email enumeration)
    if (!user) {
      return { ok: true, message: "If an account exists for that email, we've sent a reset link." }
    }

    if (!user.passwordHash) {
      return { ok: true, message: "If an account exists for that email, we've sent a reset link." }
    }

    const rawToken = crypto.randomBytes(32).toString("hex")
    const hashedToken = crypto.createHash("sha256").update(rawToken).digest("hex")
    const expiry = new Date(Date.now() + 3600000) // 1 hour from now

    await getDb()
      .update(users)
      .set({
        resetPasswordToken: hashedToken,
        resetPasswordExpires: expiry,
      })
      .where(eq(users.id, user.id))

    const base = getSiteOrigin()
    const resetUrl = `${base}/reset-password?token=${rawToken}`

    await sendAuthTransactionalEmail({
      to: [email],
      subject: `Reset your ${APP_NAME} password`,
      textBody: `You requested a password reset. Click the link below to reset it:\n\n${resetUrl}\n\nIf you didn't request this, you can safely ignore this email.`,
      htmlBody: buildPasswordResetEmailFragment({
        appName: APP_NAME,
        resetUrl,
      }),
    })

    return { ok: true, message: "If an account exists for that email, we've sent a reset link." }
  } catch (err) {
    console.error("Forgot password error:", err)
    return { error: "Failed to process request. Please try again later." }
  }
}

/**
 * Reset password using a valid token.
 */
export async function resetPasswordAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await bootstrapRuntimeSecretsSafe()

  const token = formData.get("token")
  const password = formData.get("password")
  const confirmPassword = formData.get("confirmPassword")

  if (!token || typeof token !== "string") {
    return { error: "Invalid or missing reset token." }
  }

  const parsed = resetPasswordSchema.safeParse({ password, confirmPassword })
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" }
  }

  if (!getAuthEnvFlags().databaseReady) {
    return { error: missingDatabaseUrlMessage() }
  }

  const hashedToken = crypto.createHash("sha256").update(token).digest("hex")

  try {
    const existing = await getDb()
      .select()
      .from(users)
      .where(eq(users.resetPasswordToken, hashedToken))
      .limit(1)
    
    const user = existing[0]

    if (!user || !user.resetPasswordExpires || user.resetPasswordExpires < new Date()) {
      return { error: "Reset link is invalid or has expired." }
    }

    const passwordHash = await hashPassword(parsed.data.password)

    await getDb()
      .update(users)
      .set({
        passwordHash,
        resetPasswordToken: null,
        resetPasswordExpires: null,
      })
      .where(eq(users.id, user.id))

    return { ok: true, message: "Your password has been reset successfully." }
  } catch (err) {
    console.error("Reset password error:", err)
    return { error: "Failed to reset password. Please try again later." }
  }
}
