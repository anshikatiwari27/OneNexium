"use server"

import { eq } from "drizzle-orm"

import { getDb } from "@/server/db/client"
import { users } from "@/server/db/schema"
import {
  formatDatabaseUserError,
  missingDatabaseUrlMessage,
} from "@/features/auth/lib/database-config-hint"
import { getAuthEnvFlags, hasAuthSecretEnv } from "@/features/auth/lib/auth-env"
import { hashPassword } from "@/server/auth/password"
import { signupSchema } from "@/features/auth/lib/auth-schemas"
import { sendSignupVerificationEmail } from "@/server/auth/email-verification"
import { bootstrapRuntimeSecrets } from "@/server/secrets/bootstrap-runtime-env"

export type SignupState = { error?: string; ok?: boolean; message?: string }

export async function signupAction(_prev: SignupState, formData: FormData): Promise<SignupState> {
  await bootstrapRuntimeSecrets()

  if (!hasAuthSecretEnv()) {
    return {
      error: "Server auth is not configured (AUTH_SECRET or NEXTAUTH_SECRET).",
    }
  }

  const flagsAfterBootstrap = getAuthEnvFlags()
  if (!flagsAfterBootstrap.databaseReady) {
    return { error: missingDatabaseUrlMessage() }
  }

  const parsed = signupSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  })

  if (!parsed.success) {
    const first = parsed.error.issues[0]
    return { error: first?.message ?? "Invalid input" }
  }

  const email = parsed.data.email.toLowerCase()

  try {
    const existing = await getDb().select().from(users).where(eq(users.email, email)).limit(1)
    if (existing[0]) {
      return { error: "An account with this email already exists. Sign in instead." }
    }

    const passwordHash = await hashPassword(parsed.data.password)

    const [inserted] = await getDb()
      .insert(users)
      .values({
        email,
        name: parsed.data.name,
        passwordHash,
      })
      .returning({ id: users.id })

    if (!inserted) {
      return { error: "Could not create your account. Please try again." }
    }

    try {
      await sendSignupVerificationEmail({
        userId: inserted.id,
        email,
        displayName: parsed.data.name.trim() || email.split("@")[0] || "there",
      })
    } catch (err) {
      console.error("[signupAction] verification email failed:", err)
      await getDb().delete(users).where(eq(users.id, inserted.id))
      return {
        error:
          "We could not send the verification email. Check your inbox limits and try again, or contact support.",
      }
    }

    return {
      ok: true,
      message: "Check your email for a verification link to finish setting up your account.",
    }
  } catch (err) {
    console.error("[signupAction]", err)
    return { error: formatDatabaseUserError(err) }
  }
}
