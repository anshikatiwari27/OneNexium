"use client"

import { useActionState } from "react"
import Link from "next/link"

import {
  adminButtonPrimaryClass,
  adminButtonSecondaryClass,
  adminFormLabelClass,
  adminInputClass,
  adminLinkAccentClass,
} from "@/features/admin/ui"
import { adminCreateTemplateAction } from "@/features/admin/templates/actions"
import type { AdminCreateTemplateActionState } from "@/features/admin/templates/actions"
import { routes } from "@/config/routes"
import { cn } from "@/shared/lib/utils"

const initial: AdminCreateTemplateActionState = { ok: true }

const textareaClass = cn(
  adminInputClass,
  "min-h-[100px] resize-y py-2.5 leading-relaxed",
)

export function AdminTemplateCreateForm() {
  const [state, formAction, isPending] = useActionState(
    adminCreateTemplateAction,
    initial,
  )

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
          <label htmlFor="tmpl-slug" className={adminFormLabelClass}>
            Slug <span className="text-destructive">*</span>
          </label>
          <input
            id="tmpl-slug"
            name="slug"
            required
            className={adminInputClass}
            placeholder="e.g. coffee-shop-landing"
            autoComplete="off"
          />
          <p className="mt-1.5 text-xs text-muted-foreground">
            URL path under /templates/… Lowercase letters, numbers, hyphens (normalized on save).
          </p>
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="tmpl-title" className={adminFormLabelClass}>
            Title <span className="text-destructive">*</span>
          </label>
          <input
            id="tmpl-title"
            name="title"
            required
            className={adminInputClass}
            placeholder="Display name"
          />
        </div>

        <div>
          <label htmlFor="tmpl-category" className={adminFormLabelClass}>
            Category <span className="text-destructive">*</span>
          </label>
          <input
            id="tmpl-category"
            name="category"
            required
            className={adminInputClass}
            placeholder="e.g. Marketing"
          />
        </div>

        <div>
          <label htmlFor="tmpl-sort" className={adminFormLabelClass}>
            Sort order
          </label>
          <input
            id="tmpl-sort"
            name="sortOrder"
            type="number"
            min={0}
            defaultValue={0}
            className={adminInputClass}
          />
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="tmpl-desc" className={adminFormLabelClass}>
            Description <span className="text-destructive">*</span>
          </label>
          <textarea
            id="tmpl-desc"
            name="description"
            required
            rows={3}
            className={textareaClass}
            placeholder="Card summary shown in the gallery"
          />
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="tmpl-prompt" className={adminFormLabelClass}>
            Short prompt <span className="text-destructive">*</span>
          </label>
          <textarea
            id="tmpl-prompt"
            name="prompt"
            required
            rows={4}
            className={textareaClass}
            placeholder="Quick-create / card prompt text"
          />
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="tmpl-detailed" className={adminFormLabelClass}>
            Detailed prompt (builder spec)
          </label>
          <textarea
            id="tmpl-detailed"
            name="detailedPrompt"
            rows={8}
            className={textareaClass}
            placeholder="Full specification used when starting from this template (optional)"
          />
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="tmpl-preview-key" className={adminFormLabelClass}>
            Preview image seed
          </label>
          <input
            id="tmpl-preview-key"
            name="previewAssetKey"
            className={adminInputClass}
            placeholder="Defaults to slug — drives picsum.photos/seed/… on cards"
          />
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="tmpl-tags" className={adminFormLabelClass}>
            Tags
          </label>
          <input
            id="tmpl-tags"
            name="tagsRaw"
            className={adminInputClass}
            placeholder="Comma-separated, e.g. retail, hero, dark-mode"
          />
        </div>

        <div className="flex items-center gap-2 sm:col-span-2">
          <input
            id="tmpl-published"
            name="isPublished"
            type="checkbox"
            className="h-4 w-4 rounded border-border"
          />
          <label htmlFor="tmpl-published" className="text-sm text-foreground">
            Published (visible in /templates when true)
          </label>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={isPending}
          className={cn(adminButtonPrimaryClass, "disabled:opacity-50")}
        >
          {isPending ? "Saving…" : "Create template"}
        </button>
        <Link
          href={routes.admin.templates}
          className={cn(adminButtonSecondaryClass, "text-center no-underline hover:no-underline")}
        >
          Cancel
        </Link>
        <Link
          href={routes.platform.templates}
          target="_blank"
          rel="noopener noreferrer"
          className={cn(adminLinkAccentClass, "text-sm")}
        >
          Open public gallery
        </Link>
      </div>
    </form>
  )
}
