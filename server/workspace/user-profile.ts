import { eq } from "drizzle-orm"

import { getDb } from "@/server/db/client"
import { users } from "@/server/db/schema"

import { WorkspaceError } from "./errors"

/** Serializable profile payload for Settings → Profile (client + server actions). */
export type ProfileSettingsDTO = {
  id: string
  email: string
  name: string | null
  image: string | null
  memberSince: string
  profileUpdatedAt: string
  emailVerifiedAt: string | null
  /** `true` when the row has a password — credentials-capable account. */
  hasPassword: boolean
  hasCompletedOnboarding: boolean
  onboardingRole: string | null
  onboardingGoal: string | null
}

export async function getProfileSettingsForUser(
  userId: string,
): Promise<ProfileSettingsDTO | null> {
  const row = await getUserProfileRow(userId)
  if (!row) return null
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    image: row.image,
    memberSince: row.createdAt.toISOString(),
    profileUpdatedAt: row.updatedAt.toISOString(),
    emailVerifiedAt: row.emailVerifiedAt?.toISOString() ?? null,
    hasPassword: Boolean(row.passwordHash),
    hasCompletedOnboarding: row.hasCompletedOnboarding,
    onboardingRole: row.onboardingRole,
    onboardingGoal: row.onboardingGoal,
  }
}

export async function getUserProfileRow(userId: string) {
  const db = getDb()
  const rows = await db.select().from(users).where(eq(users.id, userId)).limit(1)
  return rows[0] ?? null
}

export async function updateDisplayName(userId: string, name: string): Promise<void> {
  const trimmed = name.trim()
  if (!trimmed) {
    throw new WorkspaceError("BAD_REQUEST", "Name cannot be empty")
  }
  const db = getDb()
  await db
    .update(users)
    .set({ name: trimmed, updatedAt: new Date() })
    .where(eq(users.id, userId))
}

export async function updateProfileImage(
  userId: string,
  image: string | null,
): Promise<void> {
  const db = getDb()
  await db
    .update(users)
    .set({ image, updatedAt: new Date() })
    .where(eq(users.id, userId))
}

export async function completeOnboarding(
  userId: string,
  input: { displayName: string; role: string; goal: string },
): Promise<void> {
  const db = getDb()
  const name = input.displayName.trim()
  await db
    .update(users)
    .set({
      ...(name ? { name } : {}),
      hasCompletedOnboarding: true,
      onboardingRole: input.role,
      onboardingGoal: input.goal,
      updatedAt: new Date(),
    })
    .where(eq(users.id, userId))
}

export async function deleteUserAccount(userId: string): Promise<void> {
  const db = getDb()
  await db.delete(users).where(eq(users.id, userId))
}
