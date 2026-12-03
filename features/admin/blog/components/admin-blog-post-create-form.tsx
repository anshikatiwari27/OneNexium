"use client"

import { useActionState, useRef, useState } from "react"
import Link from "next/link"
import dynamic from "next/dynamic"

import {
  adminButtonPrimaryClass,
  adminButtonSecondaryClass,
  adminFormLabelClass,
  adminInputClass,
  adminLinkAccentClass,
  adminSelectClass,
} from "@/features/admin/ui"
import {
  adminCreateBlogPostAction,
  type AdminBlogPostActionState,
} from "@/features/admin/blog/actions"
import { ADMIN_BLOG_INITIAL_HTML } from "@/features/admin/blog/constants"
import { AdminBlogCoverImageField } from "@/features/admin/blog/components/admin-blog-cover-image-field"
import { routes } from "@/config/routes"

const AdminBlogRichTextEditor = dynamic(
  () => import("@/features/admin/blog/components/admin-blog-rich-text-editor").then((m) => m.AdminBlogRichTextEditor),
  { ssr: false, loading: () => <div className="h-64 animate-pulse rounded-xl border border-border/40 bg-card/30" /> },
)
import { cn } from "@/shared/lib/utils"

const initial: AdminBlogPostActionState = { ok: true }

function titleToSlug(title: string): string {
  return title
    .trim()
    .toLowerCase()
    .replace(/[\s_]+/g, "-")
    .replace(/[^a-z0-9-]/g, "")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
}

export function AdminBlogPostCreateForm() {
  const [state, formAction, isPending] = useActionState(
    adminCreateBlogPostAction,
    initial,
  )

  const slugRef = useRef<HTMLInputElement>(null)
  const [slugTouched, setSlugTouched] = useState(false)

  const publishedDefault = new Date().toISOString()

  const handleTitleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (slugTouched) return
    if (slugRef.current) {
      slugRef.current.value = titleToSlug(e.target.value)
    }
  }

  const handleSlugInput = () => {
    if (!slugTouched) setSlugTouched(true)
  }

  return (
    <form action={formAction} className="mx-auto flex max-w-3xl flex-col gap-6">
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
          <label htmlFor="blog-title" className={adminFormLabelClass}>
            Title <span className="text-destructive">*</span>
          </label>
          <input
            id="blog-title"
            name="title"
            required
            className={adminInputClass}
            onChange={handleTitleChange}
          />
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="blog-slug" className={adminFormLabelClass}>
            Slug <span className="text-destructive">*</span>
          </label>
          <input
            ref={slugRef}
            id="blog-slug"
            name="slug"
            required
            className={cn(adminInputClass, "font-mono text-sm")}
            placeholder="auto-generated from title"
            autoComplete="off"
            onInput={handleSlugInput}
          />
          <p className="mt-1.5 text-xs text-muted-foreground">
            Auto-generated from title. Edit to override. Public URL:{" "}
            <code className="rounded bg-muted px-1">/blog/your-slug</code>
          </p>
        </div>

        <div>
          <label htmlFor="blog-category" className={adminFormLabelClass}>
            Category <span className="text-destructive">*</span>
          </label>
          <input
            id="blog-category"
            name="category"
            required
            className={adminInputClass}
            placeholder="e.g. Engineering"
          />
        </div>

        <div>
          <label htmlFor="blog-read" className={adminFormLabelClass}>
            Read time (minutes) <span className="text-destructive">*</span>
          </label>
          <input
            id="blog-read"
            name="readMinutes"
            type="number"
            min={1}
            max={999}
            defaultValue={5}
            required
            className={adminInputClass}
          />
        </div>

        <div>
          <label htmlFor="blog-author-name" className={adminFormLabelClass}>
            Author name <span className="text-destructive">*</span>
          </label>
          <input
            id="blog-author-name"
            name="authorName"
            required
            className={adminInputClass}
          />
        </div>

        <div>
          <label htmlFor="blog-author-role" className={adminFormLabelClass}>
            Author role <span className="text-destructive">*</span>
          </label>
          <input
            id="blog-author-role"
            name="authorRole"
            required
            className={adminInputClass}
            placeholder="e.g. Product Engineering"
          />
        </div>

        <AdminBlogCoverImageField
          id="blog-author-image"
          name="authorImageUrl"
          label="Author image"
        />

        <div className="sm:col-span-2">
          <label htmlFor="blog-published" className={adminFormLabelClass}>
            Published at (ISO 8601) <span className="text-destructive">*</span>
          </label>
          <input
            id="blog-published"
            name="publishedAt"
            required
            defaultValue={publishedDefault}
            className={cn(adminInputClass, "font-mono text-xs")}
            placeholder="2026-04-28T12:00:00.000Z"
          />
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="blog-status" className={adminFormLabelClass}>
            Status
          </label>
          <select id="blog-status" name="status" className={adminSelectClass} defaultValue="draft">
            <option value="draft">Draft (hidden from /blog index)</option>
            <option value="published">Published</option>
          </select>
        </div>

        <AdminBlogCoverImageField id="blog-cover" />

        <div className="sm:col-span-2">
          <label htmlFor="blog-excerpt" className={adminFormLabelClass}>
            Excerpt <span className="text-destructive">*</span>
          </label>
          <textarea
            id="blog-excerpt"
            name="excerpt"
            required
            rows={3}
            className={cn(adminInputClass, "min-h-[80px] resize-y py-2.5")}
            placeholder="Card and hero summary"
          />
        </div>

        <div className="sm:col-span-2">
          <p className={adminFormLabelClass}>
            Article body <span className="text-destructive">*</span>
          </p>
          <AdminBlogRichTextEditor name="contentHtml" initialHtml={ADMIN_BLOG_INITIAL_HTML} />
          <p className="mt-1.5 text-xs text-muted-foreground">
            Rich text is stored as sanitized HTML in <code className="rounded bg-muted px-1">content_html</code> and
            shown on the public article page.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={isPending}
          className={cn(adminButtonPrimaryClass, "disabled:opacity-50")}
        >
          {isPending ? "Creating…" : "Create post"}
        </button>
        <Link
          href={routes.admin.marketingBlog}
          className={cn(adminButtonSecondaryClass, "text-center no-underline hover:no-underline")}
        >
          Cancel
        </Link>
        <Link href={routes.marketing.blog} className={cn(adminLinkAccentClass, "text-sm")} target="_blank" rel="noopener noreferrer">
          Public blog index
        </Link>
      </div>
    </form>
  )
}
