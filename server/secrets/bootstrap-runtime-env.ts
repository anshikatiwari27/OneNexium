import { normalizeGoogleOAuthEnv } from "@/server/auth/normalize-google-oauth-env"
import { getSecretString, resolveSecretId } from "@/server/aws/secrets"

/**
 * Maps AWS Secrets Manager secret **names** (under `AWS_SECRETS_PREFIX`) to `process.env` keys.
 * Aligns with docs/AWS_CREDENTIALS.md and docs/AWS_INFRASTRUCTURE.md.
 * Auth.js v5 reads `AUTH_*`; SM may store legacy `NEXTAUTH_*` / `GOOGLE_*` / `GITHUB_*` names.
 *
 * **Canonical site / auth base URL:** several SM names map to `AUTH_URL`. Individual secret
 * fetch uses `AUTH_URL_SECRET_SUFFIXES` order (`URL` first — matches common SM name `URL`).
 */
const SECRET_NAME_TO_ENV: Record<string, string> = {
  URL: "AUTH_URL",
  APP_URL: "AUTH_URL",
  NEXTAUTH_URL: "AUTH_URL",
  NEXTAUTH_SECRET: "AUTH_SECRET",
  AUTH_SECRET: "AUTH_SECRET",
  GOOGLE_CLIENT_ID: "AUTH_GOOGLE_ID",
  GOOGLE_CLIENT_SECRET: "AUTH_GOOGLE_SECRET",
  GITHUB_CLIENT_ID: "AUTH_GITHUB_ID",
  GITHUB_CLIENT_SECRET: "AUTH_GITHUB_SECRET",
  DATABASE_URL: "DATABASE_URL",
  REDIS_URL: "REDIS_URL",
  ADMIN_API_KEY: "ADMIN_API_KEY",
  ADMIN_MIDDLEWARE_SECRET: "ADMIN_MIDDLEWARE_SECRET",
  SES_FROM_EMAIL: "AWS_SES_FROM",
  SES_CONFIGURATION_SET: "AWS_SES_CONFIGURATION_SET",
  /** Auth transactional (password reset, OTP) — maps to `EMAIL_FROM_AUTH` */
  EMAIL_FROM_AUTH: "EMAIL_FROM_AUTH",
  /** Internal / product notifications — maps to `EMAIL_FROM_ALERTS` */
  EMAIL_FROM_ALERTS: "EMAIL_FROM_ALERTS",
  /** Reply-To for automated mail (e.g. support inbox) */
  EMAIL_REPLY_TO: "EMAIL_REPLY_TO",
  SES_REPLY_TO: "AWS_SES_REPLY_TO",
  SES_CONFIGURATION_SET_AUTH: "SES_CONFIGURATION_SET_AUTH",
  SES_CONFIGURATION_SET_NOTIFICATIONS: "SES_CONFIGURATION_SET_NOTIFICATIONS",
  S3_BUCKET: "AWS_S3_BUCKET",
  MCP_AUTH_TOKEN: "MCP_AUTH_TOKEN",
  ANTHROPIC_API_KEY: "ANTHROPIC_API_KEY",
  ECR_REGISTRY: "ECR_REGISTRY",
  AUTH_ADMIN_EMAILS: "AUTH_ADMIN_EMAILS",
  /** Base URL of the AI core (FastAPI + FastMCP). Read by server/ai/mcp-client.ts. */
  MCP_BASE_URL: "MCP_BASE_URL",
  /** Public hostname suffix for generated tenant URLs (e.g. `sites.onenexium.com`). */
  APPS_DOMAIN: "APPS_DOMAIN",
  /** Langfuse observability (optional — stub no-ops without keys). */
  LANGFUSE_SECRET_KEY: "LANGFUSE_SECRET_KEY",
  LANGFUSE_PUBLIC_KEY: "LANGFUSE_PUBLIC_KEY",
  LANGFUSE_HOST: "LANGFUSE_HOST",
  /** Anthropic model overrides (optional — safe defaults in server/ai/model-routing.ts). */
  ANTHROPIC_MODEL_OPUS: "ANTHROPIC_MODEL_OPUS",
  ANTHROPIC_MODEL_SONNET: "ANTHROPIC_MODEL_SONNET",
  ANTHROPIC_MODEL_HAIKU: "ANTHROPIC_MODEL_HAIKU",
  /** Stripe (Credit Management Engine — pack purchases & webhooks). */
  STRIPE_SECRET_KEY: "STRIPE_SECRET_KEY",
  STRIPE_PUBLISHABLE_KEY: "STRIPE_PUBLISHABLE_KEY",
  STRIPE_WEBHOOK_SECRET: "STRIPE_WEBHOOK_SECRET",
  /** Optional JSON catalog override for credit packs (otherwise server defaults are used). */
  CREDIT_PACKS: "CREDIT_PACKS",
  /** Shared secret for `/api/internal/credits/*` cron endpoints (Step 9). */
  CREDITS_CRON_SECRET: "CREDITS_CRON_SECRET",
  /** Feature flag: enable the Credit Management Engine (reserve/meter/settle flow). */
  CREDITS_ENGINE_ENABLED: "CREDITS_ENGINE_ENABLED",
}

/** First successful fetch wins (secret id = prefix + suffix). */
const AUTH_URL_SECRET_SUFFIXES = ["URL", "APP_URL", "NEXTAUTH_URL"] as const

/**
 * One JSON secret (e.g. `…/github`) can hold GitHub OAuth pairs. Tried in order.
 * Keys inside JSON may be `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` or console-style
 * names like `github client id` (normalized below).
 *
 * We try both the prefixed id (`onenexium/platform/github`) and the unprefixed id
 * (`github`) — some teams store the bundle at the root of Secrets Manager.
 * Access to the unprefixed id depends on the IAM policy of the caller; if it is
 * denied the call simply falls through to the next candidate.
 */
const GITHUB_JSON_SECRET_SUFFIXES = ["github", "GITHUB"] as const
const GITHUB_JSON_SECRET_ROOT_IDS = ["github", "GITHUB"] as const

let bootstrapPromise: Promise<void> | null = null
let bootstrapStatusLogged = false

function logBootstrapStatusOnce(): void {
  if (bootstrapStatusLogged) return
  bootstrapStatusLogged = true
  const googleReady = Boolean(
    (process.env.AUTH_GOOGLE_ID?.trim() ||
      process.env.GOOGLE_CLIENT_ID?.trim()) &&
      (process.env.AUTH_GOOGLE_SECRET?.trim() ||
        process.env.GOOGLE_CLIENT_SECRET?.trim()),
  )
  const githubReady = hasGitHubOAuthEnv()
  const authUrl = process.env.AUTH_URL?.trim() || "(unset)"
  const databaseReady = Boolean(process.env.DATABASE_URL?.trim())
  const secretReady = Boolean(
    process.env.AUTH_SECRET?.trim() || process.env.NEXTAUTH_SECRET?.trim(),
  )
  console.log(
    `[onenexium][secrets] bootstrap complete: google=${googleReady} github=${githubReady} authSecret=${secretReady} database=${databaseReady} authUrl=${authUrl}`,
  )
  if (!githubReady) {
    console.warn(
      "[onenexium][secrets] GitHub OAuth credentials not loaded. Expected one of: AWS Secrets Manager id 'onenexium/platform/github' (JSON with client_id/client_secret), 'onenexium/platform/GITHUB_CLIENT_ID' + 'onenexium/platform/GITHUB_CLIENT_SECRET', or 'onenexium/platform/GITHUB_ID' + 'onenexium/platform/GITHUB_SECRET'. The GitHub sign-in button will be hidden until this is fixed.",
    )
  }
}

/**
 * When AUTH_URL is still empty after SM bootstrap, derive it from NEXT_PUBLIC_SITE_URL.
 * This prevents OAuth redirect mismatches when the SM has no URL/APP_URL/NEXTAUTH_URL secret.
 */
function deriveAuthUrlFromSiteUrl() {
  if (process.env.AUTH_URL?.trim()) return
  const site = process.env.NEXT_PUBLIC_SITE_URL?.trim()
  if (!site) return
  try {
    const origin = new URL(site).origin
    if (origin === "http://localhost" || origin === "http://localhost:3000") return
    assignIfEmpty("AUTH_URL", origin)
    assignIfEmpty("NEXTAUTH_URL", origin)
  } catch {
    // invalid URL
  }
}

/** AWS RDS expects TLS; append sslmode if the URL has no ssl params yet. */
function ensureRdsSslOnDatabaseUrl() {
  const raw = process.env.DATABASE_URL?.trim()
  if (!raw) return
  if (raw.includes("sslmode=") || raw.includes("ssl=")) return
  if (!raw.includes("rds.amazonaws.com")) return
  process.env.DATABASE_URL = raw.includes("?")
    ? `${raw}&sslmode=require`
    : `${raw}?sslmode=require`
}

function shouldRunBootstrap(): boolean {
  if (process.env.AWS_SECRETS_BOOTSTRAP === "0") return false
  if (process.env.AWS_SECRETS_JSON_ID) return true
  const prefix = process.env.AWS_SECRETS_PREFIX?.trim()
  return Boolean(prefix)
}

/**
 * Strip wrapping quotes that frequently appear in AWS Secrets Manager values
 * when users paste values from .env files or JSON into the console plaintext editor.
 */
function stripOuterQuotes(v: string): string {
  if (
    (v.startsWith('"') && v.endsWith('"')) ||
    (v.startsWith("'") && v.endsWith("'"))
  ) {
    return v.slice(1, -1).trim()
  }
  return v
}

function assignIfEmpty(envKey: string, value: string) {
  const cur = process.env[envKey]
  if (cur !== undefined && String(cur).length > 0) return
  process.env[envKey] = stripOuterQuotes(value)
}

function mergeNestedGithubOAuthBlocks(root: Record<string, unknown>) {
  const tryApply = (value: unknown) => {
    if (value && typeof value === "object" && !Array.isArray(value)) {
      applyGitHubBundledJsonPayload(value as Record<string, unknown>)
    }
  }
  tryApply(root.github)
  tryApply(root.GITHUB)
  const oauth = root.oauth
  if (oauth && typeof oauth === "object" && !Array.isArray(oauth)) {
    const o = oauth as Record<string, unknown>
    tryApply(o.github)
    tryApply(o.GITHUB)
  }
  const auth = root.auth
  if (auth && typeof auth === "object" && !Array.isArray(auth)) {
    const a = auth as Record<string, unknown>
    tryApply(a.github)
    tryApply(a.GITHUB)
  }
}

function applyJsonSecretPayload(raw: string) {
  const parsed = JSON.parse(raw) as unknown
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new Error("JSON secret must be an object")
  }
  const root = parsed as Record<string, unknown>
  for (const [k, v] of Object.entries(root)) {
    if (typeof v !== "string") continue
    assignIfEmpty(k, v)
    const mapped = SECRET_NAME_TO_ENV[k]
    if (mapped) assignIfEmpty(mapped, v)
  }
  mergeNestedGithubOAuthBlocks(root)
}

function githubJsonKeyToCanonicalEnvKey(rawKey: string): "GITHUB_CLIENT_ID" | "GITHUB_CLIENT_SECRET" | null {
  const n = rawKey.trim().toLowerCase().replace(/\s+/g, "_")
  if (
    n === "github_client_id" ||
    n === "auth_github_id" ||
    n === "client_id" ||
    n === "github_id"
  ) {
    return "GITHUB_CLIENT_ID"
  }
  if (
    n === "github_client_secret" ||
    n === "auth_github_secret" ||
    n === "client_secret" ||
    n === "github_secret"
  ) {
    return "GITHUB_CLIENT_SECRET"
  }
  if (rawKey === "GITHUB_CLIENT_ID" || rawKey === "AUTH_GITHUB_ID") return "GITHUB_CLIENT_ID"
  if (rawKey === "GITHUB_CLIENT_SECRET" || rawKey === "AUTH_GITHUB_SECRET") {
    return "GITHUB_CLIENT_SECRET"
  }
  if (rawKey === "GITHUB_ID") return "GITHUB_CLIENT_ID"
  if (rawKey === "GITHUB_SECRET") return "GITHUB_CLIENT_SECRET"
  return null
}

/**
 * Merge a JSON object from the dedicated `github` SM secret into `process.env`.
 * Supports standard keys and human-readable keys from the AWS console.
 */
function applyGitHubBundledJsonPayload(parsed: Record<string, unknown>) {
  for (const [k, v] of Object.entries(parsed)) {
    if (typeof v !== "string") continue
    const val = v.trim()
    if (!val) continue

    assignIfEmpty(k, val)
    const mappedByName = SECRET_NAME_TO_ENV[k]
    if (mappedByName) assignIfEmpty(mappedByName, val)

    const canonical = githubJsonKeyToCanonicalEnvKey(k)
    if (canonical) {
      assignIfEmpty(canonical, val)
      const mapped = SECRET_NAME_TO_ENV[canonical]
      if (mapped) assignIfEmpty(mapped, val)
    }
  }
}

const GITHUB_DOTENV_BLOB_KEYS = new Set([
  "AUTH_GITHUB_ID",
  "AUTH_GITHUB_SECRET",
  "GITHUB_CLIENT_ID",
  "GITHUB_CLIENT_SECRET",
  "GITHUB_ID",
  "GITHUB_SECRET",
])

/**
 * Some teams store `…/github` as newline-separated `KEY=value` (not JSON). Only merge
 * GitHub-related keys so arbitrary lines do not pollute `process.env`.
 */
function mergeGithubDotenvStyleBlob(raw: string) {
  for (const line of raw.split("\n")) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith("#")) continue
    const eq = trimmed.indexOf("=")
    if (eq === -1) continue
    const key = trimmed.slice(0, eq).trim()
    let val = trimmed.slice(eq + 1).trim()
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1)
    }
    if (!key || !val) continue
    if (!GITHUB_DOTENV_BLOB_KEYS.has(key) && githubJsonKeyToCanonicalEnvKey(key) === null) {
      continue
    }
    applyGitHubBundledJsonPayload({ [key]: val })
  }
}

function hasGitHubOAuthEnv(): boolean {
  const id =
    process.env.AUTH_GITHUB_ID?.trim() ||
    process.env.GITHUB_CLIENT_ID?.trim() ||
    process.env.GITHUB_ID?.trim()
  const secret =
    process.env.AUTH_GITHUB_SECRET?.trim() ||
    process.env.GITHUB_CLIENT_SECRET?.trim() ||
    process.env.GITHUB_SECRET?.trim()
  return Boolean(id && secret)
}

async function loadGitHubBundledSecret() {
  if (hasGitHubOAuthEnv()) return

  const candidates: string[] = []
  for (const suffix of GITHUB_JSON_SECRET_SUFFIXES) {
    candidates.push(resolveSecretId(suffix))
  }
  // Also try the unprefixed id — harmless if the IAM role denies it.
  for (const rootId of GITHUB_JSON_SECRET_ROOT_IDS) {
    if (!candidates.includes(rootId)) candidates.push(rootId)
  }

  for (const secretId of candidates) {
    try {
      const raw = (await getSecretString(secretId)).trim()
      if (!raw) continue
      if (raw.startsWith("{")) {
        const parsed = JSON.parse(raw) as unknown
        if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
          continue
        }
        applyGitHubBundledJsonPayload(parsed as Record<string, unknown>)
      } else {
        mergeGithubDotenvStyleBlob(raw)
      }
      if (hasGitHubOAuthEnv()) return
    } catch {
      // Missing, not JSON, or inaccessible — try next candidate.
    }
  }
}

/**
 * NextAuth v4 / docs often use `GITHUB_ID` + `GITHUB_SECRET` as SM suffixes or .env keys.
 * Kept separate from SECRET_NAME_TO_ENV so we do not skip one alias when both map to AUTH_GITHUB_*.
 */
async function loadGitHubLegacyIndividualSecrets() {
  if (hasGitHubOAuthEnv()) return
  if (!process.env.AWS_SECRETS_PREFIX?.trim()) return
  try {
    const id = (await getSecretString(resolveSecretId("GITHUB_ID"))).trim()
    if (id) assignIfEmpty("AUTH_GITHUB_ID", id)
  } catch {
    // no legacy-named secret
  }
  try {
    const secret = (await getSecretString(resolveSecretId("GITHUB_SECRET"))).trim()
    if (secret) assignIfEmpty("AUTH_GITHUB_SECRET", secret)
  } catch {
    // no legacy-named secret
  }
}

async function loadAuthUrlFromIndividualSecrets() {
  if (process.env.AUTH_URL?.trim()) return
  for (const suffix of AUTH_URL_SECRET_SUFFIXES) {
    try {
      const secretId = resolveSecretId(suffix)
      const value = (await getSecretString(secretId)).trim()
      if (value.length > 0) {
        assignIfEmpty("AUTH_URL", value)
        assignIfEmpty("NEXTAUTH_URL", value)
        return
      }
    } catch {
      // Missing or inaccessible: try next alias
    }
  }
}

async function loadIndividualSecrets() {
  const prefix = process.env.AWS_SECRETS_PREFIX?.trim()
  if (!prefix) return

  await loadAuthUrlFromIndividualSecrets()

  const byEnv = new Map<string, string>()
  for (const [secretSuffix, envKey] of Object.entries(SECRET_NAME_TO_ENV)) {
    if (envKey === "AUTH_URL") continue
    if (byEnv.has(envKey)) continue
    const cur = process.env[envKey]
    if (cur !== undefined && String(cur).length > 0) continue
    byEnv.set(envKey, secretSuffix)
  }

  const entries = [...byEnv.entries()]

  await Promise.all(
    entries.map(async ([envKey, secretSuffix]) => {
      try {
        const secretId = resolveSecretId(secretSuffix)
        const value = (await getSecretString(secretId)).trim()
        if (value.length > 0) assignIfEmpty(envKey, value)
      } catch {
        // Missing or inaccessible secret: keep .env / prior value
      }
    }),
  )
}

/**
 * Idempotent: loads Secrets Manager values into process.env before auth and other
 * server code read configuration. Safe to call multiple times.
 *
 * - When `AWS_SECRETS_JSON_ID` is set, that secret (JSON object) is merged first.
 * - When `AWS_SECRETS_PREFIX` is set, individual secrets are fetched for any still-empty env keys.
 * - Set `AWS_SECRETS_BOOTSTRAP=0` to disable (local .env only).
 */
export async function bootstrapRuntimeSecrets(): Promise<void> {
  if (!shouldRunBootstrap()) return
  if (!bootstrapPromise) {
    bootstrapPromise = (async () => {
      await loadJsonBundleIfConfigured()
      /**
       * GitHub must not live only inside `loadIndividualSecrets`: that function returns
       * immediately when `AWS_SECRETS_PREFIX` is unset (JSON-only bootstrap via
       * `AWS_SECRETS_JSON_ID`). Also resolves `…/github` JSON before parallel SM fetches.
       */
      await loadGitHubBundledSecret()
      await loadGitHubLegacyIndividualSecrets()
      await loadIndividualSecrets()
      deriveAuthUrlFromSiteUrl()
      ensureRdsSslOnDatabaseUrl()
      normalizeGoogleOAuthEnv()
      logBootstrapStatusOnce()
    })().catch((err) => {
      bootstrapPromise = null
      throw err
    })
  }
  await bootstrapPromise
}

/**
 * Same as `bootstrapRuntimeSecrets` but **never throws** (logs instead).
 * Use from auth route Server Components so transient AWS/Secrets Manager failures
 * return a page instead of a 500.
 */
export async function bootstrapRuntimeSecretsSafe(): Promise<void> {
  try {
    await bootstrapRuntimeSecrets()
  } catch (err) {
    console.error(
      "[onenexium] bootstrapRuntimeSecrets failed; continuing without blocking the page:",
      err,
    )
  }
}

async function loadJsonBundleIfConfigured() {
  const id = process.env.AWS_SECRETS_JSON_ID?.trim()
  if (!id) return
  const secretId = resolveSecretId(id)
  const raw = await getSecretString(secretId)
  applyJsonSecretPayload(raw)
}
