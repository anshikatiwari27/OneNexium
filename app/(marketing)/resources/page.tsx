import ResourcesPage from "@/features/marketing-pages/resources-page"
import { buildMarketingPageMetadata, marketingSeoCopy } from "@/config/seo"
import { getFeaturedBlogPosts } from "@/server/blog/repository"
import { bootstrapRuntimeSecretsSafe } from "@/server/secrets/bootstrap-runtime-env"

export const revalidate = 3600

export const metadata = buildMarketingPageMetadata(marketingSeoCopy.resources)

export default async function MarketingResourcesPage() {
  await bootstrapRuntimeSecretsSafe()
  const blogPreview = await getFeaturedBlogPosts(3)
  return <ResourcesPage blogPreview={blogPreview} />
}
