/**
 * Normalizes Google OAuth env values after Secrets Manager / .env hydration.
 * Called from `instrumentation.ts` and `/api/auth/*` so JSON-shaped credentials
 * work even when the first request skips instrumentation ordering.
 */

function trimmedEnv(key: string): string | undefined {
  const v = process.env[key]
  if (typeof v !== "string") return undefined
  const t = v.trim()
  return t.length > 0 ? t : undefined
}

function stripOuterQuotes(v: string): string {
  if (
    (v.startsWith('"') && v.endsWith('"')) ||
    (v.startsWith("'") && v.endsWith("'"))
  ) {
    return v.slice(1, -1).trim()
  }
  return v
}

function looksLikeJson(v: string): boolean {
  const t = v.trim()
  return t.startsWith("{") && t.endsWith("}")
}

type JsonObj = Record<string, unknown>

function readStringField(
  obj: JsonObj,
  keys: readonly string[],
): string | undefined {
  for (const key of keys) {
    const raw = obj[key]
    if (typeof raw !== "string") continue
    const cleaned = stripOuterQuotes(raw).trim()
    if (cleaned) return cleaned
  }
  return undefined
}

/**
 * Accept common misconfig shapes:
 * - quoted values in SM/.env: `"xxx.apps.googleusercontent.com"`
 * - pasted Google OAuth JSON object (`web` / `installed` or root-level fields)
 * - JSON accidentally placed inside AUTH_GOOGLE_ID / GOOGLE_CLIENT_ID
 */
export function normalizeGoogleOAuthEnv(): void {
  const idKeys = ["AUTH_GOOGLE_ID", "GOOGLE_CLIENT_ID"] as const
  const secretKeys = ["AUTH_GOOGLE_SECRET", "GOOGLE_CLIENT_SECRET"] as const

  for (const key of [...idKeys, ...secretKeys]) {
    const current = trimmedEnv(key)
    if (!current) continue
    process.env[key] = stripOuterQuotes(current)
  }

  const curId = trimmedEnv("AUTH_GOOGLE_ID") ?? trimmedEnv("GOOGLE_CLIENT_ID")
  const curSecret =
    trimmedEnv("AUTH_GOOGLE_SECRET") ?? trimmedEnv("GOOGLE_CLIENT_SECRET")

  const maybeJsonSource =
    (curId && looksLikeJson(curId) ? curId : undefined) ??
    (curSecret && looksLikeJson(curSecret) ? curSecret : undefined) ??
    trimmedEnv("GOOGLE_OAUTH_JSON")

  if (!maybeJsonSource || !looksLikeJson(maybeJsonSource)) return

  try {
    const parsed = JSON.parse(maybeJsonSource) as unknown
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return
    const root = parsed as JsonObj
    const nested =
      root.web && typeof root.web === "object" && !Array.isArray(root.web)
        ? (root.web as JsonObj)
        : root.installed &&
            typeof root.installed === "object" &&
            !Array.isArray(root.installed)
          ? (root.installed as JsonObj)
          : undefined
    const source = nested ?? root

    const jsonId = readStringField(source, [
      "client_id",
      "google_client_id",
      "GOOGLE_CLIENT_ID",
      "AUTH_GOOGLE_ID",
    ])
    const jsonSecret = readStringField(source, [
      "client_secret",
      "google_client_secret",
      "GOOGLE_CLIENT_SECRET",
      "AUTH_GOOGLE_SECRET",
    ])

    if (jsonId) {
      process.env.AUTH_GOOGLE_ID = jsonId
      process.env.GOOGLE_CLIENT_ID = jsonId
    }
    if (jsonSecret) {
      process.env.AUTH_GOOGLE_SECRET = jsonSecret
      process.env.GOOGLE_CLIENT_SECRET = jsonSecret
    }
  } catch {
    // Keep existing env values when JSON parsing fails.
  }
}
