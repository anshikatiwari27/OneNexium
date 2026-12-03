/**
 * Auth.js uses `AUTH_URL` (and legacy `NEXTAUTH_URL`) in two important ways:
 *
 * 1. **`reqWithEnvURL`** (next-auth) replaces the **incoming request’s origin** with the env
 *    URL’s origin before running handlers. If `AUTH_URL` does not match the host the browser
 *    is actually using (mis-set env, apex vs `www`, or load balancer headers), CSRF and session
 *    handling break — credentials sign-in can fail with no database error.
 *
 * 2. OAuth redirect URIs and other absolute URLs depend on a correct canonical site URL.
 *
 * **Process bootstrap** (`syncPublicAuthUrlWithDeployment`): when `NEXT_PUBLIC_SITE_URL` is a
 * non-local URL and `AUTH_URL` is missing or still points at localhost, set both to the site
 * origin so processes started with partial env still get a consistent default.
 *
 * **Per auth request** (`syncPublicAuthUrlFromRequest`): use `NEXT_PUBLIC_SITE_URL` only when
 * its hostname aligns with the request’s public host (from `Host` / `x-forwarded-*`). Otherwise
 * use the request-derived origin so `reqWithEnvURL` matches the browser.
 *
 * Idempotent. Safe to call from `instrumentation.ts`, `auth.ts`, and the auth route handler.
 *
 * Client-side sign-out uses `signOutOnCurrentOrigin` so users stay on the host they are
 * browsing even if env alignment fails once.
 */
function tryHostname(url: string): string | null {
  try {
    return new URL(url).hostname.toLowerCase()
  } catch {
    return null
  }
}

function isLoopbackHost(hostname: string): boolean {
  return (
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "[::1]" ||
    hostname.endsWith(".localhost")
  )
}

function isLocalBaseUrl(url: string): boolean {
  const h = tryHostname(url)
  if (!h) return false
  return isLoopbackHost(h)
}

function stripWww(hostname: string): string {
  const h = hostname.toLowerCase()
  return h.startsWith("www.") ? h.slice(4) : h
}

/** True when public site hostname matches the request host (exact or apex ↔ www). */
function publicHostsAlign(siteHostname: string, requestHostname: string): boolean {
  const a = siteHostname.toLowerCase()
  const b = requestHostname.toLowerCase()
  if (a === b) return true
  return stripWww(a) === stripWww(b)
}

export function syncPublicAuthUrlWithDeployment(): void {
  const site = process.env.NEXT_PUBLIC_SITE_URL?.trim()
  const rawAuth =
    process.env.AUTH_URL?.trim() || process.env.NEXTAUTH_URL?.trim()

  if (site && !isLocalBaseUrl(site)) {
    let siteOrigin: string
    try {
      siteOrigin = new URL(site).origin
    } catch {
      siteOrigin = site
    }

    const authMissingOrLoopback = !rawAuth || isLocalBaseUrl(rawAuth)

    if (authMissingOrLoopback) {
      process.env.AUTH_URL = siteOrigin
      process.env.NEXTAUTH_URL = siteOrigin
    }
  }
}

type HeaderGetter = { headers: { get(name: string): string | null } }

function firstHeaderValue(input: string | null): string | null {
  if (!input) return null
  const first = input.split(",")[0]?.trim()
  return first && first.length > 0 ? first : null
}

function inferPublicOriginFromHeaders(req: HeaderGetter): string | null {
  const xfProto = firstHeaderValue(req.headers.get("x-forwarded-proto"))
  const xfHost = firstHeaderValue(req.headers.get("x-forwarded-host"))
  const host = firstHeaderValue(req.headers.get("host"))

  let proto = xfProto
  if (!proto) {
    const cfVisitor = firstHeaderValue(req.headers.get("cf-visitor"))
    if (cfVisitor) {
      try {
        const parsed = JSON.parse(cfVisitor) as { scheme?: string }
        if (parsed?.scheme) proto = parsed.scheme
      } catch {
        // ignore
      }
    }
  }
  if (!proto) proto = host?.startsWith("localhost") ? "http" : "https"

  const chosenHost = xfHost || host
  if (!chosenHost) return null

  const origin = `${proto}://${chosenHost}`
  const hostName = tryHostname(origin)
  if (!hostName || isLoopbackHost(hostName)) return null

  return origin
}

/**
 * Request-aware canonicalization for Auth.js handlers (ALB, Cloudflare, direct `Host`).
 */
export function syncPublicAuthUrlFromRequest(req: HeaderGetter): void {
  const inferred = inferPublicOriginFromHeaders(req)
  const inferredHost = inferred ? tryHostname(inferred) : null

  const site = process.env.NEXT_PUBLIC_SITE_URL?.trim()
  if (site && !isLocalBaseUrl(site)) {
    try {
      const siteOrigin = new URL(site).origin
      const siteHost = tryHostname(siteOrigin)
      if (
        siteHost &&
        inferredHost &&
        !isLoopbackHost(inferredHost) &&
        publicHostsAlign(siteHost, inferredHost)
      ) {
        process.env.AUTH_URL = siteOrigin
        process.env.NEXTAUTH_URL = siteOrigin
        return
      }
    } catch {
      // Fall through to request-derived origin.
    }
  }

  if (inferred && inferredHost && !isLoopbackHost(inferredHost)) {
    process.env.AUTH_URL = inferred
    process.env.NEXTAUTH_URL = inferred
  }
}
