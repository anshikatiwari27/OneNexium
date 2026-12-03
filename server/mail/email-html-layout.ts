import { APP_NAME, BRAND_COLORS, TRANSACTIONAL_EMAIL_LOGO_URL } from "@/shared/lib/brand"

/**
 * Safe for text nodes and general HTML character data (not for unquoted attribute contexts).
 */
export function escapeHtmlForEmail(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
}

/** Minimal escaping for double-quoted HTML attributes (URLs, etc.). */
export function escapeHtmlAttribute(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;")
}

/**
 * Canonical HTTPS origin for public assets (`public/`) in outbound email.
 * Uses the same sources as app links (`NEXT_PUBLIC_SITE_URL`, then `AUTH_URL`).
 */
export function resolvePublicAssetOrigin(): string {
  const raw =
    process.env.NEXT_PUBLIC_SITE_URL?.trim() || process.env.AUTH_URL?.trim() || ""
  if (!raw) return ""
  try {
    return new URL(raw).origin
  } catch {
    return ""
  }
}

/**
 * Absolute URL for the transactional logo so remote mail clients can fetch it.
 */
export function publicBrandLogoUrl(): string {
  const origin = resolvePublicAssetOrigin()
  const path = TRANSACTIONAL_EMAIL_LOGO_URL.startsWith("/")
    ? TRANSACTIONAL_EMAIL_LOGO_URL
    : `/${TRANSACTIONAL_EMAIL_LOGO_URL}`
  if (!origin) return path
  return `${origin}${path}`
}

const sans =
  "system-ui,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif"

/**
 * Wraps inner HTML (body fragment only) in the shared transactional shell: premium header,
 * logo (`TRANSACTIONAL_EMAIL_LOGO_URL`), content card, and legal footer.
 */
export function wrapTransactionalEmailHtml(innerFragment: string): string {
  const logoSrc = publicBrandLogoUrl()
  const origin = resolvePublicAssetOrigin()
  const brand = escapeHtmlForEmail(APP_NAME)
  const safeLogoSrc = escapeHtmlAttribute(logoSrc)
  const siteHome = origin ? `${origin}/` : ""
  const logoLinkOpen = siteHome
    ? `<a href="${escapeHtmlAttribute(siteHome)}" style="text-decoration:none;display:inline-block;" target="_blank" rel="noopener noreferrer">`
    : ""
  const logoLinkClose = siteHome ? `</a>` : ""

  const accent = BRAND_COLORS.primary
  const outerBg = "#ececef"
  const cardBg = "#ffffff"
  const footerRule = "#e4e4e7"
  const footerMuted = "#71717a"
  const year = new Date().getUTCFullYear()

  const visit =
    siteHome ?
      `<a href="${escapeHtmlAttribute(siteHome)}" style="color:${footerMuted};text-decoration:underline;" target="_blank" rel="noopener noreferrer">Visit website</a>`
    : ""

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="color-scheme" content="light" />
  <meta name="supported-color-schemes" content="light" />
  <title>${brand}</title>
</head>
<body style="margin:0;padding:0;background-color:${outerBg};">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:${outerBg};padding:36px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;">
          <tr>
            <td style="padding:0 0 12px;font-family:${sans};font-size:12px;line-height:1.4;color:${footerMuted};text-align:center;">
              ${visit ? `${visit}<span style="color:#d4d4d8;"> &nbsp;·&nbsp; </span>` : ""}<span style="color:${footerMuted};">${brand}</span>
            </td>
          </tr>
          <tr>
            <td style="border-radius:18px;overflow:hidden;background-color:${cardBg};box-shadow:0 1px 0 rgba(15,15,15,0.06),0 12px 40px rgba(15,15,15,0.08);border:1px solid #e0e0e4;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="height:4px;line-height:4px;font-size:0;background-color:${accent};">&nbsp;</td>
                </tr>
                <tr>
                  <td style="padding:40px 36px 32px;text-align:center;background:linear-gradient(180deg,#ffffff 0%,#fafafa 100%);">
                    ${logoLinkOpen}
                      <img src="${safeLogoSrc}" alt="${brand}" width="200" style="display:block;margin:0 auto;max-width:200px;width:200px;height:auto;border:0;outline:none;" />
                    ${logoLinkClose}
                  </td>
                </tr>
                <tr>
                  <td style="padding:8px 40px 44px;font-family:${sans};font-size:15px;line-height:1.6;color:#3f3f46;background-color:${cardBg};">
                    ${innerFragment.trim()}
                  </td>
                </tr>
                <tr>
                  <td style="padding:22px 40px 26px;background-color:#fafafa;font-family:${sans};font-size:12px;line-height:1.55;color:${footerMuted};text-align:center;border-top:1px solid ${footerRule};">
                    <span style="color:#a1a1aa;">Transactional email</span>
                    <span style="color:#d4d4d8;"> &nbsp;·&nbsp; </span>
                    <span style="color:${footerMuted};">&copy; ${year} ${brand}</span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:20px 8px 0;font-family:${sans};font-size:11px;line-height:1.5;color:#a1a1aa;text-align:center;">
              ${brand} is committed to keeping your account secure. Never share verification or reset links with anyone.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`
}
