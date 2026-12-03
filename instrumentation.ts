/**
 * Runs once per Node.js server process (next dev / next start).
 * Hydrates process.env from AWS Secrets Manager before route handlers run.
 * Edge runtime does not execute this file.
 */

import { normalizeGoogleOAuthEnv } from "@/server/auth/normalize-google-oauth-env"

export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return

  try {
    const { bootstrapRuntimeSecrets } = await import(
      "./server/secrets/bootstrap-runtime-env"
    )
    await bootstrapRuntimeSecrets()
    normalizeGoogleOAuthEnv()
    if (
      process.env.NODE_ENV === "development" &&
      !process.env.DATABASE_URL?.trim() &&
      process.env.AWS_SECRETS_PREFIX?.trim() &&
      process.env.AWS_SECRETS_BOOTSTRAP !== "0"
    ) {
      console.warn(
        "[onenexium] DATABASE_URL is empty after secrets bootstrap. Local dev without AWS? Add to .env.local: AWS_SECRETS_BOOTSTRAP=0, DATABASE_URL, AUTH_SECRET — then npm run db:push and restart.",
      )
    }
    const { syncPublicAuthUrlWithDeployment } = await import(
      "@/server/auth/sync-public-auth-url"
    )
    syncPublicAuthUrlWithDeployment()
  } catch (err) {
    console.error("[onenexium] instrumentation: secrets bootstrap failed:", err)
  }
}
