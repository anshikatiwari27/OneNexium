import type { BlogPost } from "@/features/blog/types"
import type { BlogPostRow } from "@/server/db/schema"
import { normalizeStoredMediaUrl } from "@/server/aws/s3"
import { blogSectionsSchema } from "./blog-sections.schema"
import {
  blogHtmlHasMeaningfulText,
  sanitizeBlogContentHtml,
} from "./sanitize-content-html"

export function blogRowToPost(row: BlogPostRow): BlogPost {
  const coverFromDb = normalizeStoredMediaUrl(row.coverImageUrl)
  const authorImageUrl = normalizeStoredMediaUrl(row.authorImageUrl) ?? undefined

  const htmlRaw = row.contentHtml
  let htmlSanitized = ""
  try {
    htmlSanitized = sanitizeBlogContentHtml(htmlRaw ?? "")
  } catch (e) {
    console.error(`[blog] sanitize failed slug=${row.slug}`, e)
    htmlSanitized = ""
  }
  const useHtml = blogHtmlHasMeaningfulText(htmlSanitized)

  if (useHtml) {
    return {
      slug: row.slug,
      title: row.title,
      excerpt: row.excerpt,
      category: row.category,
      ...(coverFromDb ? { coverImageUrl: coverFromDb } : {}),
      publishedAt: row.publishedAt.toISOString(),
      readMinutes: row.readMinutes,
      author: {
        name: row.authorName,
        role: row.authorRole,
        ...(authorImageUrl ? { imageUrl: authorImageUrl } : {}),
      },
      contentHtml: htmlSanitized,
      sections: [],
    }
  }

  const parsed = blogSectionsSchema.safeParse(row.sections)
  if (!parsed.success) {
    console.error(
      `[blog] invalid sections JSON slug=${row.slug}: ${parsed.error.message}`,
    )
    return {
      slug: row.slug,
      title: row.title,
      excerpt: row.excerpt,
      category: row.category,
      ...(coverFromDb ? { coverImageUrl: coverFromDb } : {}),
      publishedAt: row.publishedAt.toISOString(),
      readMinutes: row.readMinutes,
      author: {
        name: row.authorName,
        role: row.authorRole,
        ...(authorImageUrl ? { imageUrl: authorImageUrl } : {}),
      },
      sections: [],
    }
  }

  return {
    slug: row.slug,
    title: row.title,
    excerpt: row.excerpt,
    category: row.category,
    ...(coverFromDb ? { coverImageUrl: coverFromDb } : {}),
    publishedAt: row.publishedAt.toISOString(),
    readMinutes: row.readMinutes,
    author: {
      name: row.authorName,
      role: row.authorRole,
    },
    sections: parsed.data,
  }
}
