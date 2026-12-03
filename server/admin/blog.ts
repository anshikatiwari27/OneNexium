import { randomUUID } from "node:crypto"

import { and, asc, count, desc, eq, ilike, or } from "drizzle-orm"

import { normalizeStoredMediaUrl } from "@/server/aws/s3"
import { blogSectionsSchema } from "@/server/blog/blog-sections.schema"
import { blogSectionsToHtml } from "@/server/blog/sections-to-html"
import {
  blogHtmlHasMeaningfulText,
  sanitizeBlogContentHtml,
} from "@/server/blog/sanitize-content-html"
import { getDb } from "@/server/db/client"
import { blogPosts } from "@/server/db/schema"

import { escapeLikeUserInput } from "./like-escape"
import { UUID_RE } from "./ids"
import {
  type PaginatedResult,
  parsePagination,
  toPaginatedResult,
} from "./types"

export const ADMIN_BLOG_STATUSES = ["draft", "published"] as const
export type AdminBlogPostStatus = (typeof ADMIN_BLOG_STATUSES)[number]

export type AdminBlogListRow = {
  id: string
  slug: string
  title: string
  excerpt: string
  category: string
  status: string
  publishedAt: Date
  updatedAt: Date
  coverImageUrl: string | null
  authorName: string
  authorImageUrl: string | null
}

export type AdminBlogPostDetail = {
  id: string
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
  /** HTML for TipTap (unsanitized DB value or derived from legacy sections). */
  initialContentHtml: string
  status: string
  createdAt: Date
  updatedAt: Date
}

export type AdminBlogListStatusFilter = "all" | AdminBlogPostStatus

function normalizeSlug(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[\s_]+/g, "-")
    .replace(/[^a-z0-9-]/g, "")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
}

function buildBlogSearchWhere(q: string | undefined) {
  const trimmed = q?.trim()
  if (!trimmed) return undefined
  const pattern = `%${escapeLikeUserInput(trimmed)}%`
  return or(
    ilike(blogPosts.slug, pattern),
    ilike(blogPosts.title, pattern),
    ilike(blogPosts.category, pattern),
    ilike(blogPosts.excerpt, pattern),
    ilike(blogPosts.authorName, pattern),
  )
}

function statusWhere(filter: AdminBlogListStatusFilter) {
  if (filter === "all") return undefined
  return eq(blogPosts.status, filter)
}

export function parseAdminBlogListStatus(
  raw: string | null | undefined,
): AdminBlogListStatusFilter {
  if (raw === "draft" || raw === "published") return raw
  return "all"
}

export async function listBlogPostsForAdmin(opts: {
  q?: string | null
  page?: string | null
  pageSize?: string | null
  status?: AdminBlogListStatusFilter
}): Promise<PaginatedResult<AdminBlogListRow>> {
  const { page, pageSize } = parsePagination(opts.page, opts.pageSize)
  const offset = (page - 1) * pageSize
  const db = getDb()
  const search = buildBlogSearchWhere(opts.q ?? undefined)
  const st = statusWhere(opts.status ?? "all")
  const combined =
    search && st ? and(search, st) : search ?? st ?? undefined

  const [countRow] = await db
    .select({ c: count() })
    .from(blogPosts)
    .where(combined)

  const total = Number(countRow?.c ?? 0)

  const rawRows = await db
    .select({
      id: blogPosts.id,
      slug: blogPosts.slug,
      title: blogPosts.title,
      excerpt: blogPosts.excerpt,
      category: blogPosts.category,
      status: blogPosts.status,
      publishedAt: blogPosts.publishedAt,
      updatedAt: blogPosts.updatedAt,
      coverImageUrl: blogPosts.coverImageUrl,
      authorName: blogPosts.authorName,
      authorImageUrl: blogPosts.authorImageUrl,
    })
    .from(blogPosts)
    .where(combined)
    .orderBy(desc(blogPosts.publishedAt), asc(blogPosts.title))
    .limit(pageSize)
    .offset(offset)

  const rows = rawRows.map((r) => ({
    ...r,
    coverImageUrl: normalizeStoredMediaUrl(r.coverImageUrl),
    authorImageUrl: normalizeStoredMediaUrl(r.authorImageUrl),
  }))

  return toPaginatedResult(rows, total, page, pageSize)
}

export async function getBlogPostDetailForAdmin(
  postId: string,
): Promise<AdminBlogPostDetail | null> {
  if (!UUID_RE.test(postId)) return null
  const db = getDb()
  const [row] = await db.select().from(blogPosts).where(eq(blogPosts.id, postId)).limit(1)
  if (!row) return null

  const parsedSections = blogSectionsSchema.safeParse(row.sections)
  const fallbackSections = parsedSections.success ? parsedSections.data : []

  const initialContentHtml =
    row.contentHtml != null && row.contentHtml.trim() !== ""
      ? sanitizeBlogContentHtml(row.contentHtml)
      : blogSectionsToHtml(fallbackSections)

  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    excerpt: row.excerpt,
    category: row.category,
    publishedAt: row.publishedAt,
    readMinutes: row.readMinutes,
    authorName: row.authorName,
    authorRole: row.authorRole,
    authorImageUrl: normalizeStoredMediaUrl(row.authorImageUrl),
    coverImageUrl: normalizeStoredMediaUrl(row.coverImageUrl),
    initialContentHtml,
    status: row.status,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }
}

export type UpsertBlogPostForAdminInput = {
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
  /** Raw HTML from the admin editor — sanitized before persistence. */
  contentHtml: string
  status: AdminBlogPostStatus
}

export async function createBlogPostForAdmin(
  input: UpsertBlogPostForAdminInput,
): Promise<
  { ok: true; id: string; slug: string } | { ok: false; message: string }
> {
  const slug = normalizeSlug(input.slug)
  if (!slug || slug.length < 2) {
    return {
      ok: false,
      message: "Slug must be at least 2 characters (letters, numbers, hyphens).",
    }
  }

  const html = sanitizeBlogContentHtml(input.contentHtml)
  if (!blogHtmlHasMeaningfulText(html)) {
    return { ok: false, message: "Article body cannot be empty." }
  }

  if (!ADMIN_BLOG_STATUSES.includes(input.status)) {
    return { ok: false, message: "Invalid status." }
  }

  const db = getDb()
  const [dup] = await db
    .select({ id: blogPosts.id })
    .from(blogPosts)
    .where(eq(blogPosts.slug, slug))
    .limit(1)

  if (dup) {
    return { ok: false, message: `Slug "${slug}" is already in use.` }
  }

  const id = randomUUID()

  try {
    await db.insert(blogPosts).values({
      id,
      slug,
      title: input.title.trim(),
      excerpt: input.excerpt.trim(),
      category: input.category.trim(),
      publishedAt: input.publishedAt,
      readMinutes: input.readMinutes,
      authorName: input.authorName.trim(),
      authorRole: input.authorRole.trim(),
      authorImageUrl: input.authorImageUrl,
      coverImageUrl: input.coverImageUrl,
      contentHtml: html,
      sections: [],
      status: input.status,
    })
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Insert failed"
    return { ok: false, message: msg }
  }

  return { ok: true, id, slug }
}

export async function deleteBlogPostForAdmin(
  postId: string,
): Promise<{ ok: true; slug: string } | { ok: false; message: string }> {
  if (!UUID_RE.test(postId)) {
    return { ok: false, message: "Invalid post id" }
  }

  const db = getDb()
  const [existing] = await db
    .select({ id: blogPosts.id, slug: blogPosts.slug })
    .from(blogPosts)
    .where(eq(blogPosts.id, postId))
    .limit(1)

  if (!existing) {
    return { ok: false, message: "Post not found" }
  }

  try {
    await db.delete(blogPosts).where(eq(blogPosts.id, postId))
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Delete failed"
    return { ok: false, message: msg }
  }

  return { ok: true, slug: existing.slug }
}

export async function updateBlogPostForAdmin(
  postId: string,
  input: UpsertBlogPostForAdminInput,
): Promise<
  | { ok: true; previousSlug: string; slug: string }
  | { ok: false; message: string }
> {
  if (!UUID_RE.test(postId)) {
    return { ok: false, message: "Invalid post id" }
  }

  const slug = normalizeSlug(input.slug)
  if (!slug || slug.length < 2) {
    return {
      ok: false,
      message: "Slug must be at least 2 characters (letters, numbers, hyphens).",
    }
  }

  const html = sanitizeBlogContentHtml(input.contentHtml)
  if (!blogHtmlHasMeaningfulText(html)) {
    return { ok: false, message: "Article body cannot be empty." }
  }

  if (!ADMIN_BLOG_STATUSES.includes(input.status)) {
    return { ok: false, message: "Invalid status." }
  }

  const db = getDb()
  const [existing] = await db
    .select({ id: blogPosts.id, slug: blogPosts.slug })
    .from(blogPosts)
    .where(eq(blogPosts.id, postId))
    .limit(1)

  if (!existing) {
    return { ok: false, message: "Post not found" }
  }

  const previousSlug = existing.slug

  const [slugOwner] = await db
    .select({ id: blogPosts.id })
    .from(blogPosts)
    .where(eq(blogPosts.slug, slug))
    .limit(1)

  if (slugOwner && slugOwner.id !== postId) {
    return { ok: false, message: `Slug "${slug}" is already in use.` }
  }

  try {
    await db
      .update(blogPosts)
      .set({
        slug,
        title: input.title.trim(),
        excerpt: input.excerpt.trim(),
        category: input.category.trim(),
        publishedAt: input.publishedAt,
        readMinutes: input.readMinutes,
        authorName: input.authorName.trim(),
        authorRole: input.authorRole.trim(),
        authorImageUrl: input.authorImageUrl,
        coverImageUrl: input.coverImageUrl,
        contentHtml: html,
        sections: [],
        status: input.status,
        updatedAt: new Date(),
      })
      .where(eq(blogPosts.id, postId))
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Update failed"
    return { ok: false, message: msg }
  }

  return { ok: true, previousSlug, slug }
}
