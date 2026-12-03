import LandingPage from "@/features/landing/landing-page"
import { buildMarketingPageMetadata, marketingSeoCopy } from "@/config/seo"
import { getFeaturedBlogPosts } from "@/server/blog/repository"
import { bootstrapRuntimeSecretsSafe } from "@/server/secrets/bootstrap-runtime-env"

export const revalidate = 3600

export const metadata = buildMarketingPageMetadata(marketingSeoCopy.home)

/** Marketing home — blog teasers are loaded from Postgres (`blog_posts`). */
export default async function Home() {
  await bootstrapRuntimeSecretsSafe()
  const featuredBlogPosts = await getFeaturedBlogPosts(3)
  return <LandingPage featuredBlogPosts={featuredBlogPosts} />
}
