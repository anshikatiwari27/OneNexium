import { eq } from "drizzle-orm"

import { getDb } from "@/server/db/client"
import { users } from "@/server/db/schema"

import { resolveProfileImageForClient } from "@/server/workspace/profile-image-url"

import { verifyPassword } from "./password"
import { EmailNotVerifiedError } from "./email-not-verified"
import { OauthOnlyAccountError } from "./oauth-only-account"

export async function authorizeCredentialsUser(input: {
  email: string
  password: string
}): Promise<{
  id: string
  email: string
  name?: string | null
  image?: string | null
  hasCompletedOnboarding: boolean
} | null> {
  const email = input.email.trim().toLowerCase()
  if (!email || !input.password) return null

  const rows = await getDb().select().from(users).where(eq(users.email, email)).limit(1)
  const row = rows[0]
  if (!row) return null

  const hash = row.passwordHash?.trim()
  if (!hash) {
    throw new OauthOnlyAccountError()
  }

  const ok = await verifyPassword(input.password, hash)
  if (!ok) return null

  if (!row.emailVerifiedAt) {
    throw new EmailNotVerifiedError()
  }

  return {
    id: row.id,
    email: row.email,
    name: row.name,
    image: resolveProfileImageForClient(row.id, row.image),
    hasCompletedOnboarding: row.hasCompletedOnboarding,
  }
}
