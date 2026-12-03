/**
 * URL matching for auth gates — **no imports** from `routes.ts` or other app modules.
 * Keeps `auth.config` (and the Edge middleware bundle) free of heavy dependency chains.
 */
export const ONBOARDING_PATHNAME = "/onboarding" as const

export const AUTH_PROTECTED_PREFIXES = [
  "/app",
  "/admin",
  "/dashboard",
  "/templates",
  "/settings",
  "/project",
] as const

export function isAuthProtectedPath(pathname: string): boolean {
  return AUTH_PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  )
}

export function isOnboardingRoute(pathname: string): boolean {
  return (
    pathname === ONBOARDING_PATHNAME ||
    pathname.startsWith(`${ONBOARDING_PATHNAME}/`)
  )
}

export function isAuthenticatedProductPath(pathname: string): boolean {
  return isAuthProtectedPath(pathname) || isOnboardingRoute(pathname)
}

/**
 * Workspace areas blocked until onboarding is finished.
 * `/admin` and `/onboarding` are excluded.
 */
export function requiresCompletedOnboarding(pathname: string): boolean {
  if (pathname === "/admin" || pathname.startsWith("/admin/")) return false
  if (isOnboardingRoute(pathname)) return false
  return isAuthProtectedPath(pathname)
}
