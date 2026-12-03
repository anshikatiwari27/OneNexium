import { and, desc, eq, ne } from "drizzle-orm"

import type { BlogPost } from "@/features/blog/types"
import { blogPosts, type BlogPostRow } from "@/server/db/schema"
import { getDb } from "@/server/db/client"

const published = eq(blogPosts.status, "published")

/**
 * Build-safe guard for marketing ISR pages.
 *
 * The marketing home (`/`) and blog index (`/blog`) use `revalidate = 3600`, which
 * Next.js prerenders at build time. Build artifacts run in environments without
 * runtime infra — `DATABASE_URL` lives only in AWS Secrets Manager and is hydrated
 * by `instrumentation.ts` at server boot, not during `next build`. Without this
 * guard, prerender crashes with `DATABASE_URL is missing` and the whole build fails.
 *
 * Returning `null` here yields an empty snapshot at build time; ISR repopulates the
 * cache on the first runtime request (when env is hydrated) — the standard Next.js
 * ISR pattern for content that depends on runtime data sources.
 *
 * At runtime the check passes and queries run normally, so a genuine DB outage still
 * throws and surfaces in observability — we only suppress the known build-time gap.
 */
function hasDatabaseUrl(): boolean {
  return Boolean(process.env.DATABASE_URL?.trim())
}

async function getBlogRowMapper() {
  const { blogRowToPost } = await import("./map-row")
  return blogRowToPost
}

async function mapBlogRows(rows: BlogPostRow[]): Promise<BlogPost[]> {
  const blogRowToPost = await getBlogRowMapper()
  return rows.map(blogRowToPost)
}

const blogCardColumns = {
  id: blogPosts.id,
  slug: blogPosts.slug,
  title: blogPosts.title,
  excerpt: blogPosts.excerpt,
  category: blogPosts.category,
  publishedAt: blogPosts.publishedAt,
  readMinutes: blogPosts.readMinutes,
  authorName: blogPosts.authorName,
  authorRole: blogPosts.authorRole,
  authorImageUrl: blogPosts.authorImageUrl,
  coverImageUrl: blogPosts.coverImageUrl,
  status: blogPosts.status,
  createdAt: blogPosts.createdAt,
  updatedAt: blogPosts.updatedAt,
} as const

type BlogCardRow = {
  slug: string
  title: string
  excerpt: string
  category: string
  publishedAt: Date
  readMinutes: number
  authorName: string
  authorRole: string
  authorImageUrl: string | null
  coverImageUrl: string | null
  [k: string]: unknown
}

function cardRowToPost(row: BlogCardRow): BlogPost {
  return {
    slug: row.slug,
    title: row.title,
    excerpt: row.excerpt,
    category: row.category,
    ...(row.coverImageUrl ? { coverImageUrl: row.coverImageUrl } : {}),
    publishedAt: row.publishedAt.toISOString(),
    readMinutes: row.readMinutes,
    author: {
      name: row.authorName,
      role: row.authorRole,
      ...(row.authorImageUrl ? { imageUrl: row.authorImageUrl } : {}),
    },
    sections: [],
  }
}

export async function listPublishedBlogPosts(): Promise<BlogPost[]> {
  if (!hasDatabaseUrl()) return []
  const db = getDb()
  const rows = await db
    .select(blogCardColumns)
    .from(blogPosts)
    .where(published)
    .orderBy(desc(blogPosts.publishedAt))

  return rows.map(cardRowToPost)
}

export async function getPublishedBlogPostBySlug(
  slug: string,
): Promise<BlogPost | null> {
  if (!hasDatabaseUrl()) return null
  const db = getDb()
  const [row] = await db
    .select()
    .from(blogPosts)
    .where(and(eq(blogPosts.slug, slug), published))
    .limit(1)

  if (!row) return null
  const blogRowToPost = await getBlogRowMapper()
  return blogRowToPost(row)
}

export async function getFeaturedBlogPosts(limit: number): Promise<BlogPost[]> {
  if (!hasDatabaseUrl()) return []
  const db = getDb()
  const rows = await db
    .select(blogCardColumns)
    .from(blogPosts)
    .where(published)
    .orderBy(desc(blogPosts.publishedAt))
    .limit(Math.max(1, limit))

  return rows.map(cardRowToPost)
}

export async function getRelatedBlogPosts(
  slug: string,
  limit: number,
  category?: string,
): Promise<BlogPost[]> {
  if (!hasDatabaseUrl()) return []
  const db = getDb()
  const cap = Math.max(1, limit)

  if (category) {
    const sameCat = await db
      .select(blogCardColumns)
      .from(blogPosts)
      .where(
        and(published, ne(blogPosts.slug, slug), eq(blogPosts.category, category)),
      )
      .orderBy(desc(blogPosts.publishedAt))
      .limit(cap)

    if (sameCat.length >= cap) return sameCat.map(cardRowToPost)

    const usedSlugs = new Set(sameCat.map((r) => r.slug))
    usedSlugs.add(slug)
    const backfill = await db
      .select(blogCardColumns)
      .from(blogPosts)
      .where(and(published, ne(blogPosts.slug, slug)))
      .orderBy(desc(blogPosts.publishedAt))
      .limit(cap * 2)

    const merged = [...sameCat]
    for (const r of backfill) {
      if (merged.length >= cap) break
      if (!usedSlugs.has(r.slug)) merged.push(r)
    }
    return merged.map(cardRowToPost)
  }

  const rows = await db
    .select(blogCardColumns)
    .from(blogPosts)
    .where(and(published, ne(blogPosts.slug, slug)))
    .orderBy(desc(blogPosts.publishedAt))
    .limit(cap)

  return rows.map(cardRowToPost)
}

export async function listDistinctCategories(): Promise<string[]> {
  if (!hasDatabaseUrl()) return []
  const db = getDb()
  const rows = await db
    .selectDistinct({ category: blogPosts.category })
    .from(blogPosts)
    .where(published)
    .orderBy(blogPosts.category)

  return rows.map((r) => r.category)
}

/** Slim rows for `sitemap.xml` — avoids loading full `sections` JSON for every post. */
export async function listPublishedBlogSitemapEntries(): Promise<
  { slug: string; lastModified: Date }[]
> {
  if (!hasDatabaseUrl()) return []
  const db = getDb()
  const rows = await db
    .select({
      slug: blogPosts.slug,
      updatedAt: blogPosts.updatedAt,
    })
    .from(blogPosts)
    .where(published)
    .orderBy(desc(blogPosts.publishedAt))

  return rows.map((r) => ({ slug: r.slug, lastModified: r.updatedAt }))
}
