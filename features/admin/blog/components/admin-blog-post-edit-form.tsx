"use client"

import { useActionState } from "react"
import Link from "next/link"
import dynamic from "next/dynamic"

import {
  adminButtonPrimaryClass,
  adminButtonSecondaryClass,
  adminFormLabelClass,
  adminInputClass,
  adminSelectClass,
} from "@/features/admin/ui"
import {
  adminUpdateBlogPostAction,
  type AdminBlogPostActionState,
} from "@/features/admin/blog/actions"
import { AdminBlogCoverImageField } from "@/features/admin/blog/components/admin-blog-cover-image-field"
import { routes } from "@/config/routes"

const AdminBlogRichTextEditor = dynamic(
  () => import("@/features/admin/blog/components/admin-blog-rich-text-editor").then((m) => m.AdminBlogRichTextEditor),
  { ssr: false, loading: () => <div className="h-64 animate-pulse rounded-xl border border-border/40 bg-card/30" /> },
)
import type { AdminBlogPostDetail } from "@/server/admin/blog"
import { cn } from "@/shared/lib/utils"

const initial: AdminBlogPostActionState = { ok: true }

type Props = {
  post: AdminBlogPostDetail
}

export function AdminBlogPostEditForm({ post }: Props) {
  const [state, formAction, isPending] = useActionState(
    adminUpdateBlogPostAction,
    initial,
  )

  const publicHref = `${routes.marketing.blog}/${post.slug}`

  return (
    <form action={formAction} className="mx-auto flex max-w-3xl flex-col gap-6">
      <input type="hidden" name="postId" value={post.id} />

      {state.ok === false ? (
        <p
          className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive"
          role="alert"
        >
          {state.error}
        </p>
      ) : null}

      <div className="grid gap-5 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label htmlFor="blog-edit-slug" className={adminFormLabelClass}>
            Slug <span className="text-destructive">*</span>
          </label>
          <input
            id="blog-edit-slug"
            name="slug"
            required
            defaultValue={post.slug}
            className={adminInputClass}
            autoComplete="off"
          />
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="blog-edit-title" className={adminFormLabelClass}>
            Title <span className="text-destructive">*</span>
          </label>
          <input
            id="blog-edit-title"
            name="title"
            required
            defaultValue={post.title}
            className={adminInputClass}
          />
        </div>

        <div>
          <label htmlFor="blog-edit-category" className={adminFormLabelClass}>
            Category <span className="text-destructive">*</span>
          </label>
          <input
            id="blog-edit-category"
            name="category"
            required
            defaultValue={post.category}
            className={adminInputClass}
          />
        </div>

        <div>
          <label htmlFor="blog-edit-read" className={adminFormLabelClass}>
            Read time (minutes) <span className="text-destructive">*</span>
          </label>
          <input
            id="blog-edit-read"
            name="readMinutes"
            type="number"
            min={1}
            max={999}
            required
            defaultValue={post.readMinutes}
            className={adminInputClass}
          />
        </div>

        <div>
          <label htmlFor="blog-edit-author-name" className={adminFormLabelClass}>
            Author name <span className="text-destructive">*</span>
          </label>
          <input
            id="blog-edit-author-name"
            name="authorName"
            required
            defaultValue={post.authorName}
            className={adminInputClass}
          />
        </div>

        <div>
          <label htmlFor="blog-edit-author-role" className={adminFormLabelClass}>
            Author role <span className="text-destructive">*</span>
          </label>
          <input
            id="blog-edit-author-role"
            name="authorRole"
            required
            defaultValue={post.authorRole}
            className={adminInputClass}
          />
        </div>

        <AdminBlogCoverImageField
          id="blog-edit-author-image"
          name="authorImageUrl"
          label="Author image"
          defaultValue={post.authorImageUrl ?? ""}
        />

        <div className="sm:col-span-2">
          <label htmlFor="blog-edit-published" className={adminFormLabelClass}>
            Published at (ISO 8601) <span className="text-destructive">*</span>
          </label>
          <input
            id="blog-edit-published"
            name="publishedAt"
            required
            defaultValue={post.publishedAt.toISOString()}
            className={cn(adminInputClass, "font-mono text-xs")}
          />
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="blog-edit-status" className={adminFormLabelClass}>
            Status
          </label>
          <select
            id="blog-edit-status"
            name="status"
            className={adminSelectClass}
            defaultValue={post.status === "draft" ? "draft" : "published"}
          >
            <option value="draft">Draft (hidden from /blog index)</option>
            <option value="published">Published</option>
          </select>
        </div>

        <AdminBlogCoverImageField id="blog-edit-cover" defaultValue={post.coverImageUrl ?? ""} />

        <div className="sm:col-span-2">
          <label htmlFor="blog-edit-excerpt" className={adminFormLabelClass}>
            Excerpt <span className="text-destructive">*</span>
          </label>
          <textarea
            id="blog-edit-excerpt"
            name="excerpt"
            required
            rows={3}
            defaultValue={post.excerpt}
            className={cn(adminInputClass, "min-h-[80px] resize-y py-2.5")}
          />
        </div>

        <div className="sm:col-span-2">
          <p className={adminFormLabelClass}>
            Article body <span className="text-destructive">*</span>
          </p>
          <div key={post.id}>
            <AdminBlogRichTextEditor
              name="contentHtml"
              initialHtml={post.initialContentHtml}
            />
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={isPending}
          className={cn(adminButtonPrimaryClass, "disabled:opacity-50")}
        >
          {isPending ? "Saving…" : "Save changes"}
        </button>
        <Link
          href={routes.admin.marketingBlog}
          className={cn(adminButtonSecondaryClass, "text-center no-underline hover:no-underline")}
        >
          ← All posts
        </Link>
        {post.status === "published" ? (
          <Link
            href={publicHref}
            className={cn(adminButtonSecondaryClass, "text-center no-underline hover:no-underline")}
            target="_blank"
            rel="noopener noreferrer"
          >
            View on site
          </Link>
        ) : null}
      </div>
    </form>
  )
}
