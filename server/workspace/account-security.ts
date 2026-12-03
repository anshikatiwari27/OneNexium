import { eq } from "drizzle-orm"

import { hashPassword, verifyPassword } from "@/server/auth/password"
import { getDb } from "@/server/db/client"
import { users } from "@/server/db/schema"

import { WorkspaceError } from "./errors"
import { getUserProfileRow } from "./user-profile"

/**
 * Updates password hash for a signed-in credentials user after verifying the current password.
 * Clears any in-flight email reset tokens so stale links cannot be reused.
 */
export async function changePasswordForUser(
  userId: string,
  input: { currentPassword: string; newPassword: string },
): Promise<void> {
  const row = await getUserProfileRow(userId)
  if (!row?.passwordHash) {
    throw new WorkspaceError(
      "BAD_REQUEST",
      "Password sign-in is not enabled for this account. Use Google or GitHub, or contact support.",
    )
  }

  const currentOk = await verifyPassword(input.currentPassword, row.passwordHash)
  if (!currentOk) {
    throw new WorkspaceError("BAD_REQUEST", "Current password is incorrect.")
  }

  if (input.newPassword === input.currentPassword) {
    throw new WorkspaceError(
      "BAD_REQUEST",
      "New password must be different from your current password.",
    )
  }

  const passwordHash = await hashPassword(input.newPassword)
  const db = getDb()
  await db
    .update(users)
    .set({
      passwordHash,
      resetPasswordToken: null,
      resetPasswordExpires: null,
      updatedAt: new Date(),
    })
    .where(eq(users.id, userId))
}
