import { eq } from "drizzle-orm"

import { getDb } from "@/server/db/client"
import { users, type UserRow } from "@/server/db/schema"
import { isWorkspaceManagedProfileImageUrl } from "@/server/workspace/profile-image-url"

function postgresErrorCode(err: unknown): string | undefined {
  if (!err || typeof err !== "object") return undefined
  const e = err as { code?: string; cause?: unknown }
  if (typeof e.code === "string") return e.code
  return postgresErrorCode(e.cause)
}

function isUniqueViolation(err: unknown): boolean {
  return postgresErrorCode(err) === "23505"
}

async function applyOAuthProfileSync(
  row: Pick<UserRow, "id" | "name" | "image">,
  input: {
    email: string
    name?: string | null
    image?: string | null
  },
): Promise<string> {
  const db = getDb()
  const keepCustomAvatar = isWorkspaceManagedProfileImageUrl(row.image)
  await db
    .update(users)
    .set({
      name: input.name ?? row.name,
      image: keepCustomAvatar ? row.image : input.image ?? row.image,
      updatedAt: new Date(),
    })
    .where(eq(users.id, row.id))
  return row.id
}

/**
 * Ensures an OAuth user (Google, GitHub, etc.) exists in Postgres and returns the stable UUID
 * used as Auth.js `token.sub` / `session.user.id`.
 */
export async function ensureOAuthUserRow(input: {
  email: string
  name?: string | null
  image?: string | null
}): Promise<string> {
  const email = input.email.trim().toLowerCase()
  if (!email) {
    throw new Error("OAuth user missing email")
  }

  const db = getDb()
  const existing = await db.select().from(users).where(eq(users.email, email)).limit(1)
  const row = existing[0]
  if (row) {
    return applyOAuthProfileSync(row, input)
  }

  try {
    const [inserted] = await db
      .insert(users)
      .values({
        email,
        name: input.name ?? null,
        image: input.image ?? null,
        passwordHash: null,
        emailVerifiedAt: new Date(),
      })
      .returning({ id: users.id })

    if (!inserted) {
      throw new Error("Failed to create OAuth user row")
    }
    return inserted.id
  } catch (err) {
    if (!isUniqueViolation(err)) throw err
    const retry = await db.select().from(users).where(eq(users.email, email)).limit(1)
    const concurrent = retry[0]
    if (!concurrent) throw err
    return applyOAuthProfileSync(concurrent, input)
  }
}
