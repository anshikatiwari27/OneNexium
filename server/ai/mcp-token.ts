/**
 * Short-lived HS256 JWT used to authenticate platform → AI core calls.
 *
 * The AI core verifies the signature with the same `MCP_AUTH_TOKEN` secret and
 * uses the `pid` claim to scope every tool call to a single project (see
 * `onenexium-ai-core/src/core/auth.py`).  Token lifetime is intentionally
 * short (10 min) so a compromised token is almost instantly useless.
 */
import { SignJWT } from "jose"

const DEFAULT_TTL_SECONDS = 10 * 60 // 10 minutes

export interface MintMcpTokenInput {
  userId: string
  workspaceId?: string | null
  projectId: string
  /** Override TTL for long-running self-heal loops (max 30 min). */
  ttlSeconds?: number
}

function getSecret(): Uint8Array {
  const raw = process.env.MCP_AUTH_TOKEN?.trim()
  if (!raw) {
    throw new Error(
      "MCP_AUTH_TOKEN is not set — the platform cannot talk to the AI core.",
    )
  }
  return new TextEncoder().encode(raw)
}

/**
 * Returns a signed JWT with claims `{ sub, wid, pid, exp }`.  Issued with
 * `HS256` so the AI core can verify with `PyJWT.decode(..., algorithms=['HS256'])`.
 */
export async function mintMcpToken(input: MintMcpTokenInput): Promise<string> {
  const ttl = Math.min(
    30 * 60,
    Math.max(60, input.ttlSeconds ?? DEFAULT_TTL_SECONDS),
  )
  const now = Math.floor(Date.now() / 1000)

  return await new SignJWT({
    wid: input.workspaceId ?? undefined,
    pid: input.projectId,
  })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(input.userId)
    .setIssuedAt(now)
    .setExpirationTime(now + ttl)
    .sign(getSecret())
}
