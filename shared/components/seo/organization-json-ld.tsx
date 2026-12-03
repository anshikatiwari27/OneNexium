import { absoluteUrl, getSiteOrigin } from "@/config/seo"
import { siteConfig } from "@/config/site"
import { LOGO_URL } from "@/shared/lib/brand"

/**
 * Sitewide Organization + WebSite structured data for public marketing pages.
 */
export function OrganizationJsonLd() {
  const origin = getSiteOrigin()
  const logoUrl = absoluteUrl(LOGO_URL)
  const sameAs = [siteConfig.links.twitter, siteConfig.links.github].filter(
    (u) => typeof u === "string" && u.length > 0,
  )

  const graph = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": `${origin}/#organization`,
        name: siteConfig.name,
        url: origin,
        logo: {
          "@type": "ImageObject",
          url: logoUrl,
        },
        ...(sameAs.length > 0 ? { sameAs } : {}),
      },
      {
        "@type": "WebSite",
        "@id": `${origin}/#website`,
        name: siteConfig.name,
        url: origin,
        description: siteConfig.description,
        publisher: { "@id": `${origin}/#organization` },
      },
    ],
  }

  return (
    <script
      type="application/ld+json"
      // Safe: graph is built from trusted config + brand constants only.
      dangerouslySetInnerHTML={{ __html: JSON.stringify(graph) }}
    />
  )
}
