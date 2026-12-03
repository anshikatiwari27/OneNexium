/**
 * Create or update a **verified** email/password user intended for /admin login
 * and print how to set AUTH_ADMIN_EMAILS.
 *
 * Sets `users.is_platform_admin` so /admin works in production without duplicating
 * the email in `AUTH_ADMIN_EMAILS`. You can still add the email to
 * `AUTH_ADMIN_EMAILS` for an env-only break-glass list.
 *
 *   **Secrets Manager (recommended, same as production app):** same IAM and
 *   AWS_SECRETS_PREFIX / AWS_SECRETS_JSON_ID as the Next process, then:
 *     npm run db:seed-admin
 *   **Or** fetch DATABASE_URL from SM in the shell, then run the script (see db:migrate:sm):
 *     npm run db:seed-admin:sm
 *
 *   `loadLocalEnvForCli` only applies optional .env* files; it is not the source
 *   of production credentials.
 *
 * Env (optional):
 *   ADMIN_SEED_EMAIL    default admin@local.onenexium.com
 *   ADMIN_SEED_PASSWORD default Local_Admin_2026!aA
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

/** Helps confirm the seed tool and the running app use the same Postgres (same host + db name). */
function logDatabaseFingerprintForCli() {
  const raw = process.env.DATABASE_URL?.trim()
  if (!raw) return
  try {
    const normalized = raw.replace(
      /^(postgres|postgresql)(\+\w+)?:\/\//i,
      "postgres://",
    )
    const u = new URL(normalized)
    const name =
      (u.pathname || "").replace(/^\//, "").split("?")[0] || "(default)"
    // eslint-disable-next-line no-console -- CLI operator visibility
    console.log(
      `[onenexium] db:seed-admin target: host=${u.hostname} database=${name}`,
    )
  } catch {
    // eslint-disable-next-line no-console -- CLI operator visibility
    console.log(
      "[onenexium] db:seed-admin: DATABASE_URL is set (could not parse for host/db logging).",
    )
  }
}

async function main() {
  loadLocalEnvForCli()
  await bootstrapRuntimeSecrets()
  requireDatabaseUrlOrExit("db:seed-admin")
  logDatabaseFingerprintForCli()
  const email = (process.env.ADMIN_SEED_EMAIL || "admin@local.onenexium.com")
    .trim()
    .toLowerCase()
  const password =
    process.env.ADMIN_SEED_PASSWORD || "Local_Admin_2026!aA"
  if (password.length < 8) {
    console.error("ADMIN_SEED_PASSWORD must be at least 8 characters.")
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
        name: "Local admin",
        isPlatformAdmin: true,
        updatedAt: new Date(),
      })
      .where(eq(users.id, existing.id))
    console.log("Updated admin seed user (verified + password). id:", existing.id)
  } else {
    const [row] = await db
      .insert(users)
      .values({
        email,
        name: "Local admin",
        passwordHash: hash,
        emailVerifiedAt: new Date(),
        hasCompletedOnboarding: true,
        isPlatformAdmin: true,
      })
      .returning({ id: users.id })
    console.log("Created admin seed user. id:", row?.id)
  }

  console.log("")
  console.log("Login at /login with email + password (credentials provider).")
  console.log("  Email:   ", email)
  console.log("  Password:", password, "(set ADMIN_SEED_PASSWORD to override)")
  console.log("")
  console.log(
    "/admin access: this user has is_platform_admin=true in the database (no SM email list required).",
  )
  console.log("Optional: also set AUTH_ADMIN_EMAILS in Secrets Manager, e.g.:")
  console.log(`  AUTH_ADMIN_EMAILS=${email}`)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
