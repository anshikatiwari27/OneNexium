import Link from "next/link"

import { routes } from "@/config/routes"
import {
  AdminDescriptionList,
  AdminPage,
  AdminPageHeader,
  AdminPanel,
  adminButtonSecondaryClass,
  adminLinkAccentClass,
} from "@/features/admin/ui"
import type { AdminTemplateDetail } from "@/server/admin/templates"
import { templatePreviewImageUrl } from "@/shared/lib/template-preview-url"

import { AdminTemplateRowForm } from "./admin-template-row-form"

type Props = {
  template: AdminTemplateDetail
}

function dash(v: string | null | undefined) {
  if (v == null || String(v).trim() === "") return "—"
  return v
}

/**
 * Full catalog row inspector: metadata, prompts, preview, publish (super admin).
 */
export function AdminTemplateDetailView({ template: t }: Props) {
  const previewUrl = templatePreviewImageUrl(t.previewAssetKey)
  const galleryHref = routes.platform.templateDetail(t.slug)

  return (
    <AdminPage size="wide">
      <AdminPageHeader
        eyebrow="Template"
        title={t.title}
        description={`Template id · ${t.id}`}
        action={
          <div className="flex flex-wrap gap-2">
            <Link href={routes.admin.templates} className={adminButtonSecondaryClass}>
              ← All templates
            </Link>
            <Link href={galleryHref} className={adminButtonSecondaryClass}>
              Open in gallery
            </Link>
          </div>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <div className="flex flex-col gap-6">
          <AdminPanel title="Metadata">
            <AdminDescriptionList
              items={[
                { label: "Slug", value: <span className="font-mono text-xs">{t.slug}</span> },
                { label: "Category", value: t.category },
                {
                  label: "Published",
                  value: t.isPublished ? "Yes" : "No",
                },
                { label: "Sort order", value: String(t.sortOrder) },
                {
                  label: "Preview key",
                  value: <span className="font-mono text-xs break-all">{t.previewAssetKey}</span>,
                },
                {
                  label: "Created",
                  value: t.createdAt.toLocaleString(),
                },
                {
                  label: "Updated",
                  value: t.updatedAt.toLocaleString(),
                },
              ]}
            />
            <div className="mt-4 border-t border-border/50 pt-4">
              <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Publishing
              </p>
              <AdminTemplateRowForm templateId={t.id} isPublished={t.isPublished} />
            </div>
          </AdminPanel>

          <AdminPanel title="Description">
            <p className="whitespace-pre-wrap text-sm text-foreground">{dash(t.description)}</p>
          </AdminPanel>

          <AdminPanel title="Tags">
            {t.tags.length === 0 ? (
              <p className="text-sm text-muted-foreground">No tags</p>
            ) : (
              <ul className="flex flex-wrap gap-2">
                {t.tags.map((tag) => (
                  <li
                    key={tag}
                    className="rounded-md bg-muted/80 px-2.5 py-1 text-xs font-medium text-foreground"
                  >
                    {tag}
                  </li>
                ))}
              </ul>
            )}
          </AdminPanel>
        </div>

        <div className="flex flex-col gap-6">
          <AdminPanel title="Preview">
            <div className="overflow-hidden rounded-xl border border-border/60 bg-muted/40 ring-1 ring-border/40">
              {/* eslint-disable-next-line @next/next/no-img-element -- Picsum URL from seed */}
              <img
                src={previewUrl}
                alt=""
                width={960}
                height={600}
                className="aspect-[16/10] w-full object-cover"
              />
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              Same preview users see in the gallery.{" "}
              <Link href={galleryHref} className={adminLinkAccentClass}>
                View public page
              </Link>
            </p>
          </AdminPanel>

          <AdminPanel title="Short prompt (catalog)">
            <pre className="max-h-[min(360px,50vh)] overflow-auto whitespace-pre-wrap break-words rounded-lg border border-border/50 bg-muted/30 p-3 text-xs leading-relaxed text-foreground">
              {dash(t.prompt)}
            </pre>
          </AdminPanel>

          <AdminPanel title="Detailed prompt (site build)">
            <pre className="max-h-[min(480px,60vh)] overflow-auto whitespace-pre-wrap break-words rounded-lg border border-border/50 bg-muted/30 p-3 text-xs leading-relaxed text-foreground">
              {dash(t.detailedPrompt)}
            </pre>
          </AdminPanel>
        </div>
      </div>
    </AdminPage>
  )
}
