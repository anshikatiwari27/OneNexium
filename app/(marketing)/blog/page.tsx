import type { Metadata } from "next"
import { BlogIndexPage } from "@/features/blog"
import { buildMarketingPageMetadata, marketingSeoCopy } from "@/config/seo"
import { listPublishedBlogPosts, listDistinctCategories } from "@/server/blog/repository"
import { bootstrapRuntimeSecretsSafe } from "@/server/secrets/bootstrap-runtime-env"

/** Always query Postgres at request time — avoids serving an empty ISR snapshot from builds without DATABASE_URL. */
export const dynamic = "force-dynamic"

export const metadata: Metadata = buildMarketingPageMetadata(marketingSeoCopy.blogIndex)

export default async function BlogPage() {
  await bootstrapRuntimeSecretsSafe()
  const [posts, categories] = await Promise.all([
    listPublishedBlogPosts(),
    listDistinctCategories(),
  ])
  return <BlogIndexPage posts={posts} categories={categories} />
}
