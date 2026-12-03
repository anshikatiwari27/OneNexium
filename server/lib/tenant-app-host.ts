/**
 * Canonical public hostname **suffix** for user-generated sites:
 *   `https://{subdomain}.<SUFFIX>/`
 *
 * **AWS (see `docs/AWS_INFRASTRUCTURE.md`)**: tenant traffic is
 *   `*.sites.onenexium.com` → runtime EC2 (Traefik). That must match what we
 *   show in the product and persist on `projects.production_url`.
 *
 * **Naming**: `APPS_DOMAIN` in Secrets Manager is the full suffix
 * (e.g. `sites.onenexium.com`). The historical code default `apps.onenexium.ai`
 * was wrong for `.com` + `sites` routing and caused the UI to show a different
 * host than Traefik actually serves.
 */
export const DEFAULT_TENANT_APP_HOST_SUFFIX = "sites.onenexium.com"

export function getTenantAppHostSuffix(): string {
  const raw = process.env.APPS_DOMAIN?.trim()
  if (!raw) return DEFAULT_TENANT_APP_HOST_SUFFIX
  return raw.replace(/^https?:\/\//, "").split("/")[0] ?? DEFAULT_TENANT_APP_HOST_SUFFIX
}
