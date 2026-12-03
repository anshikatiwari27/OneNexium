import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { BlogArticlePage } from "@/features/blog"
import { siteConfig } from "@/config/site"
import { absoluteUrl, ogImageApiPath } from "@/config/seo"
import { routes } from "@/config/routes"
import { BlogPostJsonLd } from "@/shared/components/seo/blog-post-json-ld"
import {
  getPublishedBlogPostBySlug,
  getRelatedBlogPosts,
} from "@/server/blog/repository"
import { bootstrapRuntimeSecretsSafe } from "@/server/secrets/bootstrap-runtime-env"

export const dynamic = "force-dynamic"

type BlogPostPageProps = {
  params: Promise<{ slug: string }>
}

export async function generateMetadata({
  params,
}: BlogPostPageProps): Promise<Metadata> {
  await bootstrapRuntimeSecretsSafe()
  const { slug } = await params
  const post = await getPublishedBlogPostBySlug(slug)
  if (!post) {
    return { title: { absolute: `Article | ${siteConfig.name}` } }
  }

  const canonical = absoluteUrl(`${routes.marketing.blog}/${slug}`)
  const docTitle = `${post.title} | ${siteConfig.name}`
  const handle = siteConfig.twitterHandle

  const ogImages = post.coverImageUrl
    ? [{ url: post.coverImageUrl, width: 1200, height: 630, alt: post.title }]
    : [
        {
          url: ogImageApiPath(post.title, post.excerpt),
          width: 1200,
          height: 630,
          alt: post.title,
        },
      ]

  return {
    title: { absolute: docTitle },
    description: post.excerpt,
    alternates: { canonical },
    openGraph: {
      title: post.title,
      description: post.excerpt,
      url: canonical,
      siteName: siteConfig.name,
      locale: "en_US",
      type: "article",
      publishedTime: post.publishedAt,
      images: ogImages,
    },
    twitter: {
      card: "summary_large_image",
      title: post.title,
      description: post.excerpt,
      ...(handle ? { site: `@${handle}`, creator: `@${handle}` } : {}),
    },
  }
}

export default async function BlogPostPage({ params }: BlogPostPageProps) {
  await bootstrapRuntimeSecretsSafe()
  const { slug } = await params
  const post = await getPublishedBlogPostBySlug(slug)
  if (!post) notFound()

  const relatedPosts = await getRelatedBlogPosts(slug, 3, post.category)

  return (
    <>
      <BlogPostJsonLd post={post} />
      <BlogArticlePage post={post} relatedPosts={relatedPosts} />
    </>
  )
}
