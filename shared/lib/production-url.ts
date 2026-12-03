/**
 * Resolves a stored public site URL to an absolute http(s) href for <a href>.
 * Values without a scheme (e.g. `tenant.sites.example.com`) get `https://` so the
 * browser does not treat them as relative to the current admin path.
 */
export function productionUrlToAbsoluteHref(
  raw: string | null | undefined,
): string | null {
  const trimmed = raw?.trim()
  if (!trimmed) return null

  let candidate = trimmed
  if (candidate.startsWith("//")) {
    candidate = "https:" + candidate
  } else if (!/^https?:\/\//i.test(candidate)) {
    candidate = "https://" + candidate.replace(/^\/+/, "")
  }

  try {
    const u = new URL(candidate)
    if (u.protocol !== "http:" && u.protocol !== "https:") return null
    return u.href
  } catch {
    return null
  }
}
