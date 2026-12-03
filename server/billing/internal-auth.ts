/**
 * Credit Management Engine — cron / internal endpoint guard.
 *
 * Internal endpoints under `/api/internal/credits/*` are called by trusted
 * schedulers (Vercel cron, EventBridge, GitHub Actions, AWS App Runner cron),
 * not by browsers. They MUST NOT be reachable without a shared secret —
 * otherwise the public webhook surface lets anyone trigger expiry sweeps,
 * reconciliation scans, or generate noise.
 *
 * Auth contract:
 *   Header `Authorization: Bearer <CREDITS_CRON_SECRET>`, OR
 *   Header `x-credits-cron-secret: <CREDITS_CRON_SECRET>`
 *
 * Both forms are accepted; some schedulers (Vercel cron) only let you set
 * `Authorization`, others only let you set arbitrary headers. We compare in
 * constant time so a slow timing leak doesn't reveal the secret.
 *
 * Configuration:
 *   `CREDITS_CRON_SECRET` — required; loaded from .env or AWS Secrets
 *   Manager (see `server/secrets/bootstrap-runtime-env.ts`). When unset,
 *   ALL internal endpoints fail closed with 503 — better than silently
 *   accepting unauthenticated requests in dev.
 */
import { timingSafeEqual } from "node:crypto"

export type InternalAuthFailure =
  | { ok: false; status: 503; reason: "not_configured" }
  | { ok: false; status: 401; reason: "missing_secret" }
  | { ok: false; status: 403; reason: "wrong_secret" }

export type InternalAuthResult =
  | { ok: true }
  | InternalAuthFailure

/** Read the secret each call so SM rotations are picked up without restart. */
function readCronSecret(): string | null {
  const raw = process.env.CREDITS_CRON_SECRET?.trim()
  return raw && raw.length >= 16 ? raw : null
}

function extractSecretFromHeaders(headers: Headers): string | null {
  const authHeader = headers.get("authorization")?.trim()
  if (authHeader) {
    // Accept `Bearer <secret>` (RFC 6750) or just the raw token.
    const match = /^Bearer\s+(.+)$/i.exec(authHeader)
    if (match?.[1]) return match[1].trim()
    return authHeader
  }
  const custom = headers.get("x-credits-cron-secret")?.trim()
  return custom || null
}

/**
 * Constant-time compare via Node's `timingSafeEqual`. Pads to a fixed length
 * so a wrong-length submission doesn't shortcut the compare and leak the
 * secret length via timing.
 */
function safeEqual(a: string, b: string): boolean {
  const aBuf = Buffer.from(a, "utf8")
  const bBuf = Buffer.from(b, "utf8")
  // Pad shorter to longer; never shortcut on length mismatch.
  const max = Math.max(aBuf.length, bBuf.length)
  const aPad = Buffer.alloc(max)
  const bPad = Buffer.alloc(max)
  aBuf.copy(aPad)
  bBuf.copy(bPad)
  const equal = timingSafeEqual(aPad, bPad)
  return equal && aBuf.length === bBuf.length
}

/**
 * Verify a cron / internal request. Returns `{ ok: true }` on success or a
 * tagged failure with the right HTTP status. Routes call:
 *
 *   const auth = verifyInternalRequest(request.headers)
 *   if (!auth.ok) return jsonError(auth.status, auth.reason)
 */
export function verifyInternalRequest(headers: Headers): InternalAuthResult {
  const secret = readCronSecret()
  if (!secret) {
    return { ok: false, status: 503, reason: "not_configured" }
  }
  const submitted = extractSecretFromHeaders(headers)
  if (!submitted) {
    return { ok: false, status: 401, reason: "missing_secret" }
  }
  if (!safeEqual(submitted, secret)) {
    return { ok: false, status: 403, reason: "wrong_secret" }
  }
  return { ok: true }
}
