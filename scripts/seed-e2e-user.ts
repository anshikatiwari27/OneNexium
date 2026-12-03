/**
 * Create or update a **verified** credentials user for terminal / CI E2E.
 * (Login requires `email_verified_at` — see `server/auth/authorize-credentials.ts`.)
 *
 *   cd onenexium_platform && npx tsx scripts/seed-e2e-user.ts
 *
 * Env (optional):
 *   E2E_SEED_EMAIL    default e2e-terminal@local.onenexium.com
 *   E2E_SEED_PASSWORD default E2E_Test_2026!aA
 */
import { eq } from "drizzle-orm"

import { getDb } from "@/server/db/client"
import { users } from "@/server/db/schema"
import { hashPassword } from "@/server/auth/password"
import { bootstrapRuntimeSecrets } from "@/server/secrets/bootstrap-runtime-env"
import {
  loadLocalEnvForCli,
  requireDatabaseUrlOrExit,
} from "./lib/load-local-env"

async function main() {
  loadLocalEnvForCli()
  await bootstrapRuntimeSecrets()
  requireDatabaseUrlOrExit("test:e2e:seed-user")
  const email = (process.env.E2E_SEED_EMAIL || "e2e-terminal@local.onenexium.com")
    .trim()
    .toLowerCase()
  const password = process.env.E2E_SEED_PASSWORD || "E2E_Test_2026!aA"
  if (password.length < 8) {
    console.error("E2E_SEED_PASSWORD must be at least 8 characters.")
    process.exit(1)
  }

  const db = getDb()
  const hash = await hashPassword(password)
  const [existing] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, email))
    .limit(1)

  if (existing) {
    await db
      .update(users)
      .set({
        passwordHash: hash,
        emailVerifiedAt: new Date(),
        hasCompletedOnboarding: true,
        name: "E2E Terminal",
        updatedAt: new Date(),
      })
      .where(eq(users.id, existing.id))
    console.log("Updated user (verified + password):", existing.id)
    console.log("email:", email)
    return
  }

  const [row] = await db
    .insert(users)
    .values({
      email,
      name: "E2E Terminal",
      passwordHash: hash,
      emailVerifiedAt: new Date(),
      hasCompletedOnboarding: true,
    })
    .returning({ id: users.id })

  console.log("Created user:", row?.id)
  console.log("email:", email)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
