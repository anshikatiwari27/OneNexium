import type { MetadataRoute } from "next"

import {
  absoluteUrl,
  isSeoIndexingAllowed,
  marketingStaticSitemapPaths,
} from "@/config/seo"
import { routes } from "@/config/routes"
import { listPublishedBlogSitemapEntries } from "@/server/blog/repository"
import { bootstrapRuntimeSecretsSafe } from "@/server/secrets/bootstrap-runtime-env"

export const revalidate = 3600

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (!isSeoIndexingAllowed()) {
    return []
  }

  await bootstrapRuntimeSecretsSafe()

  const staticEntries: MetadataRoute.Sitemap = marketingStaticSitemapPaths().map((path) => {
    const isHome = path === routes.marketing.home
    return {
      url: absoluteUrl(path),
      lastModified: new Date(),
      changeFrequency: isHome ? "daily" : "weekly",
      priority: isHome ? 1 : 0.8,
    }
  })

  const blogPosts = await listPublishedBlogSitemapEntries()
  const blogEntries: MetadataRoute.Sitemap = blogPosts.map((row) => ({
    url: absoluteUrl(`${routes.marketing.blog}/${row.slug}`),
    lastModified: row.lastModified,
    changeFrequency: "weekly" as const,
    priority: 0.7,
  }))

  return [...staticEntries, ...blogEntries]
}
