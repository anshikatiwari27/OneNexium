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
  adminUpdateCareerAction,
  type AdminCareerActionState,
} from "@/features/admin/careers/actions"
import { routes } from "@/config/routes"

const AdminBlogRichTextEditor = dynamic(
  () => import("@/features/admin/blog/components/admin-blog-rich-text-editor").then((m) => m.AdminBlogRichTextEditor),
  { ssr: false, loading: () => <div className="h-64 animate-pulse rounded-xl border border-border/40 bg-card/30" /> },
)
import { cn } from "@/shared/lib/utils"
import type { AdminCareerPostingDetail } from "@/server/admin/careers"

const initial: AdminCareerActionState = { ok: true }

type Props = {
  posting: AdminCareerPostingDetail
  formTemplates: { id: string; name: string }[]
}

export function AdminCareerEditForm({ posting, formTemplates }: Props) {
  const [state, formAction, isPending] = useActionState(
    adminUpdateCareerAction,
    initial,
  )

  const slugRef = useRef<HTMLInputElement>(null)
  const [slugTouched, setSlugTouched] = useState(false)

  const handleSlugInput = () => {
    if (!slugTouched) setSlugTouched(true)
  }

  return (
    <form action={formAction} className="mx-auto flex max-w-3xl flex-col gap-6">
      <input type="hidden" name="postingId" value={posting.id} />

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
          <label htmlFor="career-title" className={adminFormLabelClass}>
            Job title <span className="text-destructive">*</span>
          </label>
          <input
            id="career-title"
            name="title"
            required
            defaultValue={posting.title}
            className={adminInputClass}
          />
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="career-slug" className={adminFormLabelClass}>
            Slug <span className="text-destructive">*</span>
          </label>
          <input
            ref={slugRef}
            id="career-slug"
            name="slug"
            required
            defaultValue={posting.slug}
            className={cn(adminInputClass, "font-mono text-sm")}
            autoComplete="off"
            onInput={handleSlugInput}
          />
        </div>

        <div>
          <label htmlFor="career-department" className={adminFormLabelClass}>
            Department <span className="text-destructive">*</span>
          </label>
          <input
            id="career-department"
            name="department"
            required
            defaultValue={posting.department}
            className={adminInputClass}
          />
        </div>

        <div>
          <label htmlFor="career-location" className={adminFormLabelClass}>
            Location <span className="text-destructive">*</span>
          </label>
          <input
            id="career-location"
            name="location"
            required
            defaultValue={posting.location}
            className={adminInputClass}
          />
        </div>

        <div>
          <label htmlFor="career-type" className={adminFormLabelClass}>
            Employment type <span className="text-destructive">*</span>
          </label>
          <select
            id="career-type"
            name="type"
            className={adminSelectClass}
            defaultValue={posting.type}
          >
            <option value="full-time">Full-time</option>
            <option value="part-time">Part-time</option>
            <option value="contract">Contract</option>
            <option value="internship">Internship</option>
          </select>
        </div>

        <div>
          <label htmlFor="career-experience" className={adminFormLabelClass}>
            Experience level <span className="text-destructive">*</span>
          </label>
          <input
            id="career-experience"
            name="experience"
            required
            defaultValue={posting.experience}
            className={adminInputClass}
          />
        </div>

        <div>
          <label htmlFor="career-salary" className={adminFormLabelClass}>
            Salary range
          </label>
          <input
            id="career-salary"
            name="salaryRange"
            defaultValue={posting.salaryRange ?? ""}
            className={adminInputClass}
          />
        </div>

        <div>
          <label htmlFor="career-apply-url" className={adminFormLabelClass}>
            Apply URL
          </label>
          <input
            id="career-apply-url"
            name="applyUrl"
            defaultValue={posting.applyUrl ?? ""}
            className={adminInputClass}
          />
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="career-form-template" className={adminFormLabelClass}>
            Application form template
          </label>
          <select
            id="career-form-template"
            name="formTemplateId"
            className={adminSelectClass}
            defaultValue={posting.formTemplateId ?? ""}
          >
            <option value="">None (external URL / email only)</option>
            {formTemplates.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
          <p className="mt-1.5 text-xs text-muted-foreground">
            When selected, candidates can apply directly on the career page.
          </p>
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="career-published" className={adminFormLabelClass}>
            Published at (ISO 8601) <span className="text-destructive">*</span>
          </label>
          <input
            id="career-published"
            name="publishedAt"
            required
            defaultValue={posting.publishedAt.toISOString()}
            className={cn(adminInputClass, "font-mono text-xs")}
          />
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="career-status" className={adminFormLabelClass}>
            Status
          </label>
          <select
            id="career-status"
            name="status"
            className={adminSelectClass}
            defaultValue={posting.status}
          >
            <option value="draft">Draft (hidden from /careers)</option>
            <option value="published">Published</option>
          </select>
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="career-description" className={adminFormLabelClass}>
            Short description <span className="text-destructive">*</span>
          </label>
          <textarea
            id="career-description"
            name="description"
            required
            rows={3}
            defaultValue={posting.description}
            className={cn(adminInputClass, "min-h-[80px] resize-y py-2.5")}
          />
        </div>

        <div className="sm:col-span-2">
          <p className={adminFormLabelClass}>Full job description</p>
          <AdminBlogRichTextEditor name="contentHtml" initialHtml={posting.contentHtml || "<p></p>"} />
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
          href={routes.admin.careers}
          className={cn(adminButtonSecondaryClass, "text-center no-underline hover:no-underline")}
        >
          Back to list
        </Link>
        {posting.status === "published" ? (
          <Link
            href={`${routes.marketing.careers}/${posting.slug}`}
            className={cn(adminLinkAccentClass, "text-sm")}
            target="_blank"
            rel="noopener noreferrer"
          >
            View public page
          </Link>
        ) : null}
      </div>
    </form>
  )
}
