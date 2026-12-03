"use server"

import { z } from "zod"

import { resendSignupVerificationEmail, verifyEmailWithRawToken } from "@/server/auth/email-verification"
import { bootstrapRuntimeSecrets } from "@/server/secrets/bootstrap-runtime-env"

export type VerifyEmailState = { error?: string; ok?: boolean; message?: string }

const emailSchema = z.string().trim().email("Enter a valid email address")

export async function verifyEmailWithTokenAction(
  _prev: VerifyEmailState,
  formData: FormData,
): Promise<VerifyEmailState> {
  await bootstrapRuntimeSecrets()
  const token = formData.get("token")
  if (!token || typeof token !== "string") {
    return { error: "Missing verification token." }
  }

  const result = await verifyEmailWithRawToken(token)
  if (!result.ok) {
    if (result.error === "already_verified") {
      return { ok: true, message: "This email is already verified. You can sign in." }
    }
    return { error: "This link is invalid or has expired. Request a new verification email from the sign-in page." }
  }
  return { ok: true, message: "Your email is verified. You can sign in." }
}

export async function resendVerificationEmailAction(
  _prev: VerifyEmailState,
  formData: FormData,
): Promise<VerifyEmailState> {
  await bootstrapRuntimeSecrets()
  const raw = formData.get("email")
  const parsed = emailSchema.safeParse(raw)
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid email" }
  }

  try {
    await resendSignupVerificationEmail(parsed.data)
    return {
      ok: true,
      message:
        "If an account exists for that email and still needs verification, we sent a new link.",
    }
  } catch (err) {
    console.error("[resendVerificationEmailAction]", err)
    return { error: "Could not send email. Try again later." }
  }
}
