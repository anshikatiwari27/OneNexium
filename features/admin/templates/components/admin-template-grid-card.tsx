"use client"

import Link from "next/link"

import { adminTemplatePath } from "@/config/admin-paths"
import { routes } from "@/config/routes"
import { adminButtonSecondaryClass, adminLinkAccentClass } from "@/features/admin/ui"
import { templatePreviewImageUrl } from "@/shared/lib/template-preview-url"
import type { AdminTemplateRow } from "@/server/admin/templates"
import { cn } from "@/shared/lib/utils"

import { AdminTemplateRowForm } from "./admin-template-row-form"

type AdminTemplateGridCardProps = {
  template: AdminTemplateRow
}

/**
 * Catalog tile: Picsum preview (via `previewAssetKey` seed) + publish control; matches project/user admin card chrome.
 */
export function AdminTemplateGridCard({ template: t }: AdminTemplateGridCardProps) {
  const previewUrl = templatePreviewImageUrl(t.previewAssetKey)
  const publicHref = routes.platform.templateDetail(t.slug)
  const adminHref = adminTemplatePath(t.id)

  return (
    <article
      className={cn(
        "group flex flex-col overflow-hidden rounded-2xl border border-border/60 bg-card/50 shadow-sm ring-1 ring-border/40",
        "transition-[box-shadow,ring-color,transform] hover:-translate-y-0.5 hover:shadow-md hover:ring-primary/20",
      )}
    >
      <Link
        href={adminHref}
        className="relative block focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/45"
      >
        <div className="relative h-36 w-full overflow-hidden border-b border-border/50 bg-muted">
          {/* eslint-disable-next-line @next/next/no-img-element -- dynamic Picsum URL from seed */}
          <img
            src={previewUrl}
            alt=""
            width={640}
            height={400}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
          <span className="sr-only">Open template {t.title} in admin</span>
        </div>
      </Link>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <div className="min-w-0">
          <Link
            href={adminHref}
            className={cn(adminLinkAccentClass, "line-clamp-2 text-base font-semibold leading-snug")}
          >
            {t.title}
          </Link>
          <p className="mt-1.5">
            <Link
              href={publicHref}
              target="_blank"
              rel="noopener noreferrer"
              className={cn(adminButtonSecondaryClass, "inline-block px-2 py-1 text-[11px] no-underline")}
            >
              Gallery (new tab)
            </Link>
          </p>
          <p className="mt-1 font-mono text-[11px] text-muted-foreground">{t.slug}</p>
          <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
            {t.description}
          </p>
        </div>
        <div className="mt-auto flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
          <span className="rounded-md bg-muted/70 px-2 py-0.5 font-semibold text-foreground">
            {t.category}
          </span>
          <span className="rounded-md bg-muted/70 px-2 py-0.5 tabular-nums">
            sort {t.sortOrder}
          </span>
          <span
            className={cn(
              "rounded-md px-2 py-0.5 font-medium",
              t.isPublished
                ? "bg-emerald-500/12 text-emerald-800 dark:text-emerald-300"
                : "bg-amber-500/12 text-amber-900 dark:text-amber-200",
            )}
          >
            {t.isPublished ? "Published" : "Draft"}
          </span>
        </div>
        <div className="border-t border-border/40 pt-3">
          <AdminTemplateRowForm templateId={t.id} isPublished={t.isPublished} />
        </div>
      </div>
    </article>
  )
}
