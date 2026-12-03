import type { BlogPost } from "@/features/blog/types"
import { absoluteUrl, getSiteOrigin } from "@/config/seo"
import { routes } from "@/config/routes"

type BlogPostJsonLdProps = {
  post: BlogPost
}

/**
 * BlogPosting + BreadcrumbList JSON-LD for a single article URL.
 */
export function BlogPostJsonLd({ post }: BlogPostJsonLdProps) {
  const origin = getSiteOrigin()
  const articleUrl = absoluteUrl(`${routes.marketing.blog}/${post.slug}`)
  const cover = post.coverImageUrl
    ? post.coverImageUrl.startsWith("http")
      ? post.coverImageUrl
      : absoluteUrl(post.coverImageUrl)
    : undefined

  const blogPosting: Record<string, unknown> = {
    "@type": "BlogPosting",
    "@id": `${articleUrl}#article`,
    headline: post.title,
    description: post.excerpt,
    datePublished: post.publishedAt,
    author: {
      "@type": "Person",
      name: post.author.name,
      ...(post.author.imageUrl
        ? {
            image: post.author.imageUrl.startsWith("http")
              ? post.author.imageUrl
              : absoluteUrl(post.author.imageUrl),
          }
        : {}),
    },
    publisher: {
      "@id": `${origin}/#organization`,
    },
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": articleUrl,
    },
  }

  if (cover) {
    blogPosting.image = [cover]
  }

  const breadcrumbs = {
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: "Home",
        item: origin,
      },
      {
        "@type": "ListItem",
        position: 2,
        name: "Blog",
        item: absoluteUrl(routes.marketing.blog),
      },
      {
        "@type": "ListItem",
        position: 3,
        name: post.title,
        item: articleUrl,
      },
    ],
  }

  const graph = {
    "@context": "https://schema.org",
    "@graph": [blogPosting, breadcrumbs],
  }

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(graph) }}
    />
  )
}
