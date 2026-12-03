"use server"

import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"
import { z } from "zod"

import { adminMarketingBlogPostPath } from "@/config/admin-paths"
import { routes } from "@/config/routes"
import {
  createBlogPostForAdmin,
  deleteBlogPostForAdmin,
  updateBlogPostForAdmin,
} from "@/server/admin/blog"
import { requireAdminForRsc } from "@/server/auth/require-admin"

export type AdminBlogPostActionState =
  | { ok: true }
  | { ok: false; error: string }

const upsertFieldsSchema = z.object({
  slug: z.string().trim().min(1, "Slug is required").max(200),
  title: z.string().trim().min(1, "Title is required").max(500),
  excerpt: z.string().trim().min(1, "Excerpt is required").max(20_000),
  category: z.string().trim().min(1, "Category is required").max(120),
  publishedAt: z
    .string()
    .trim()
    .min(1, "Published date is required")
    .refine((s) => !Number.isNaN(Date.parse(s)), "Invalid published date (use ISO 8601)."),
  readMinutes: z.coerce.number().int().min(1).max(999),
  authorName: z.string().trim().min(1, "Author name is required").max(200),
  authorRole: z.string().trim().min(1, "Author role is required").max(200),
  status: z.enum(["draft", "published"]),
  contentHtml: z.string().max(600_000),
  coverImageUrl: z.preprocess(
    (v) => (v == null ? "" : String(v).trim()),
    z
      .string()
      .max(2000)
      .refine(
        (s) => s === "" || s.startsWith("/") || /^https?:\/\//i.test(s),
        "Cover image must be empty, a site path (/…), or http(s) URL",
      )
      .transform((s) => (s === "" ? null : s)),
  ),
  authorImageUrl: z.preprocess(
    (v) => (v == null ? "" : String(v).trim()),
    z
      .string()
      .max(2000)
      .refine(
        (s) => s === "" || s.startsWith("/") || /^https?:\/\//i.test(s),
        "Author image must be empty, a site path (/…), or http(s) URL",
      )
      .transform((s) => (s === "" ? null : s)),
  ),
})

function revalidateBlogPublicSurfaces(opts: { slug: string; previousSlug?: string }) {
  revalidatePath(routes.admin.marketingBlog)
  revalidatePath(routes.admin.marketingBlogNew)
  revalidatePath(routes.marketing.home)
  revalidatePath(routes.marketing.blog)
  revalidatePath("/resources")
  revalidatePath(`${routes.marketing.blog}/${opts.slug}`)
  if (opts.previousSlug != null && opts.previousSlug !== opts.slug) {
    revalidatePath(`${routes.marketing.blog}/${opts.previousSlug}`)
  }
}

export async function adminCreateBlogPostAction(
  _prev: AdminBlogPostActionState | undefined,
  formData: FormData,
): Promise<AdminBlogPostActionState> {
  await requireAdminForRsc()

  const parsedFields = upsertFieldsSchema.safeParse({
    slug: formData.get("slug"),
    title: formData.get("title"),
    excerpt: formData.get("excerpt"),
    category: formData.get("category"),
    publishedAt: formData.get("publishedAt"),
    readMinutes: formData.get("readMinutes"),
    authorName: formData.get("authorName"),
    authorRole: formData.get("authorRole"),
    authorImageUrl: formData.get("authorImageUrl"),
    status: formData.get("status"),
    contentHtml: formData.get("contentHtml"),
    coverImageUrl: formData.get("coverImageUrl"),
  })

  if (!parsedFields.success) {
    const issue = parsedFields.error.issues[0]
    return {
      ok: false,
      error: issue
        ? `${issue.path.join(".") || "field"}: ${issue.message}`
        : "Invalid form",
    }
  }

  const result = await createBlogPostForAdmin({
    slug: parsedFields.data.slug,
    title: parsedFields.data.title,
    excerpt: parsedFields.data.excerpt,
    category: parsedFields.data.category,
    publishedAt: new Date(parsedFields.data.publishedAt),
    readMinutes: parsedFields.data.readMinutes,
    authorName: parsedFields.data.authorName,
    authorRole: parsedFields.data.authorRole,
    authorImageUrl: parsedFields.data.authorImageUrl,
    contentHtml: parsedFields.data.contentHtml,
    status: parsedFields.data.status,
    coverImageUrl: parsedFields.data.coverImageUrl,
  })

  if (!result.ok) {
    return { ok: false, error: result.message }
  }

  revalidateBlogPublicSurfaces({ slug: result.slug })
  redirect(adminMarketingBlogPostPath(result.id))
}

export async function adminUpdateBlogPostAction(
  _prev: AdminBlogPostActionState | undefined,
  formData: FormData,
): Promise<AdminBlogPostActionState> {
  await requireAdminForRsc()

  const postId = String(formData.get("postId") ?? "").trim()
  if (!postId) {
    return { ok: false, error: "Missing post id" }
  }

  const parsedFields = upsertFieldsSchema.safeParse({
    slug: formData.get("slug"),
    title: formData.get("title"),
    excerpt: formData.get("excerpt"),
    category: formData.get("category"),
    publishedAt: formData.get("publishedAt"),
    readMinutes: formData.get("readMinutes"),
    authorName: formData.get("authorName"),
    authorRole: formData.get("authorRole"),
    authorImageUrl: formData.get("authorImageUrl"),
    status: formData.get("status"),
    contentHtml: formData.get("contentHtml"),
    coverImageUrl: formData.get("coverImageUrl"),
  })

  if (!parsedFields.success) {
    const issue = parsedFields.error.issues[0]
    return {
      ok: false,
      error: issue
        ? `${issue.path.join(".") || "field"}: ${issue.message}`
        : "Invalid form",
    }
  }

  const result = await updateBlogPostForAdmin(postId, {
    slug: parsedFields.data.slug,
    title: parsedFields.data.title,
    excerpt: parsedFields.data.excerpt,
    category: parsedFields.data.category,
    publishedAt: new Date(parsedFields.data.publishedAt),
    readMinutes: parsedFields.data.readMinutes,
    authorName: parsedFields.data.authorName,
    authorRole: parsedFields.data.authorRole,
    authorImageUrl: parsedFields.data.authorImageUrl,
    contentHtml: parsedFields.data.contentHtml,
    status: parsedFields.data.status,
    coverImageUrl: parsedFields.data.coverImageUrl,
  })

  if (!result.ok) {
    return { ok: false, error: result.message }
  }

  revalidateBlogPublicSurfaces({
    slug: result.slug,
    previousSlug: result.previousSlug,
  })
  redirect(adminMarketingBlogPostPath(postId))
}

export async function adminDeleteBlogPostAction(
  postId: string,
): Promise<AdminBlogPostActionState> {
  await requireAdminForRsc()

  if (!postId.trim()) {
    return { ok: false, error: "Missing post id" }
  }

  const result = await deleteBlogPostForAdmin(postId)

  if (!result.ok) {
    return { ok: false, error: result.message }
  }

  revalidateBlogPublicSurfaces({ slug: result.slug })
  redirect(routes.admin.marketingBlog)
}
