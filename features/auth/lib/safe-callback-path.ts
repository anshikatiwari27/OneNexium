import { routes } from "@/config/routes"

/**
 * Validates `callbackUrl` for post-login navigation (credentials + OAuth).
 * Rejects open redirects (`//`, `https:`, `..`, etc.). Only allows our app paths.
 */
export function getSafeAppCallbackPath(
  callbackUrl: string | null | undefined,
): string | null {
  if (callbackUrl == null) return null
  const t = callbackUrl.trim()
  if (t.length === 0 || t.length > 2048) return null
  if (t.startsWith("//") || t.includes("://")) {
    return null
  }
  if (t.includes("..") || t.includes("\\")) return null
  if (!t.startsWith("/")) return null

  const pathOnly = t.split(/[?#]/, 1)[0] ?? ""
  if (!pathOnly || pathOnly.length === 0) return null

  /** Credentials pasted into the query produce paths like `/adminuser@host…` — never treat as safe. */
  if (pathOnly.includes("@")) return null

  // Never send post-login users back into auth pages (loops) or APIs
  if (
    pathOnly === routes.auth.login ||
    pathOnly === routes.auth.signup ||
    pathOnly.startsWith("/api/")
  ) {
    return null
  }

  const allowedExact = new Set([
    "/",
    routes.marketing.home,
    routes.marketing.pricing,
    routes.marketing.about,
    routes.marketing.blog,
    routes.platform.root,
    routes.platform.dashboard,
    routes.platform.projects,
    routes.platform.create,
    routes.platform.domains,
    routes.platform.settings,
    routes.platform.notifications,
    routes.platform.templates,
    routes.platform.onboarding,
    routes.admin.root,
  ])

  if (allowedExact.has(pathOnly)) {
    return t
  }

  const allowedPrefixes = [
    "/app/",
    "/admin/",
    "/project/",
    "/onboarding",
    "/templates",
    "/blog/",
    "/resources",
    "/products",
    "/solutions",
  ] as const

  for (const pre of allowedPrefixes) {
    if (pathOnly === pre) {
      return t
    }
    if (pre.endsWith("/") && pathOnly.startsWith(pre)) {
      return t
    }
    if (!pre.endsWith("/") && (pathOnly === pre || pathOnly.startsWith(`${pre}/`))) {
      return t
    }
  }

  if (pathOnly === "/settings" || pathOnly.startsWith("/settings/")) {
    return t
  }
  if (pathOnly === "/dashboard" || pathOnly.startsWith("/dashboard/")) {
    return t
  }

  return null
}
