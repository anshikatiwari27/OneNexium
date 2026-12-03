import { env } from "@/shared/lib/env"

const DEFAULT_APPS_DOMAIN = "sites.onenexium.com"

/**
 * Resolves the public URL for a deployed tenant app.
 *
 * Priority: productionUrl → previewUrl → constructed from subdomain/id.
 *
 * The `subdomain` column is currently never populated in the DB. Every
 * backend function uses `project.subdomain || project.id` as the
 * subdomain — this function mirrors that fallback via the `id` param.
 */
export function getProjectPublicSiteUrl(project: {
  id?: string | null | undefined
  productionUrl?: string | null | undefined
  previewUrl?: string | null | undefined
  subdomain?: string | null | undefined
}): string | null {
  const prod = project.productionUrl?.trim()
  if (prod && /^https?:\/\//i.test(prod)) return prod

  const preview = project.previewUrl?.trim()
  if (preview && /^https?:\/\//i.test(preview)) return preview

  const sub = project.subdomain?.trim() || project.id?.trim()
  if (!sub) return null
  const suffix =
    env.NEXT_PUBLIC_APPS_DOMAIN?.replace(/^\.+/, "").trim() ||
    DEFAULT_APPS_DOMAIN
  return `https://${sub}.${suffix}`
}
