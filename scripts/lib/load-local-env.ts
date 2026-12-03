import { loadEnvConfig } from "@next/env"

/**
 * **Optional:** merge project `.env*` into `process.env` (same rules as `next dev`).
 *
 * **Production / EC2 (Secrets Manager only):** do not rely on this. The real
 * source of truth is `bootstrapRuntimeSecrets()` in
 * `server/secrets/bootstrap-runtime-env.ts` when `AWS_SECRETS_PREFIX` and/or
 * `AWS_SECRETS_JSON_ID` is set and the host has IAM to read secrets — same as
 * the running Next.js app. If no `.env` files exist, this is a no-op.
 *
 * **Local dev:** use `.env.local` if you want a file-based DATABASE_URL; otherwise
 * set env vars the same way you do for the app.
 */
export function loadLocalEnvForCli(
  projectRoot: string = process.cwd(),
  dev: boolean = process.env.NODE_ENV !== "production",
): void {
  loadEnvConfig(projectRoot, dev)
}

const DATABASE_URL_HINT = `Production uses AWS Secrets Manager (same as the app bootstrap), not a committed .env.

  • On EC2 / tasks: set AWS_SECRETS_PREFIX and/or AWS_SECRETS_JSON_ID and an IAM role that can read secrets (same as the running app).
  • Or: npm run db:seed-admin:sm — runs scripts/drizzle-with-sm.sh seed-admin, which loads DATABASE_URL from SM (pattern matches db:migrate:sm).
  • Optional, local dev only: DATABASE_URL in .env.local; tsx scripts also call loadLocalEnvForCli when present.`

/**
 * Call after `loadLocalEnvForCli` and `bootstrapRuntimeSecrets` when a script must connect to Postgres.
 */
export function requireDatabaseUrlOrExit(context: string): void {
  if (process.env.DATABASE_URL?.trim()) return
  // eslint-disable-next-line no-console -- CLI diagnostics
  console.error(`[onenexium] ${context}: DATABASE_URL is missing.\n${DATABASE_URL_HINT}`)
  process.exit(1)
}
