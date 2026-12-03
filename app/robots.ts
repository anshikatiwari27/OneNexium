import type { MetadataRoute } from "next"

import { getSiteOrigin, isSeoIndexingAllowed } from "@/config/seo"

/**
 * Crawl policy for the marketing surface. App, admin, and auth paths are disallowed;
 * set `SEO_NOINDEX=1` on staging to disallow all agents.
 */
export default function robots(): MetadataRoute.Robots {
  if (!isSeoIndexingAllowed()) {
    return {
      rules: {
        userAgent: "*",
        disallow: "/",
      },
    }
  }

  const origin = getSiteOrigin()

  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/app/",
        "/admin/",
        "/project/",
        "/onboarding",
        "/login",
        "/signup",
        "/verify-email",
        "/forgot-password",
        "/reset-password",
        "/templates",
      ],
    },
    sitemap: `${origin}/sitemap.xml`,
  }
}
