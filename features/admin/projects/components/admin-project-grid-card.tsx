"use client"

import Link from "next/link"

import { adminProjectPath } from "@/config/admin-paths"
import { adminLinkAccentClass } from "@/features/admin/ui"
import { ProjectSiteThumbnail } from "@/features/workspace/components/project-site-thumbnail"
import type { AdminProjectRow } from "@/server/admin/projects"
import { cn } from "@/shared/lib/utils"

type AdminProjectGridCardProps = {
  project: AdminProjectRow
}

/**
 * Super-admin project tile: live site thumbnail (lazy iframe) + metadata, aligned with workspace cards.
 */
export function AdminProjectGridCard({ project }: AdminProjectGridCardProps) {
  const thumbPick = {
    _id: project.id,
    name: project.name,
    productionUrl: project.productionUrl,
    previewUrl: project.previewUrl,
    subdomain: project.subdomain,
  }

  return (
    <article className="group flex flex-col overflow-hidden rounded-2xl border border-border/60 bg-card/50 shadow-sm ring-1 ring-border/40 transition-[box-shadow,ring-color,transform] hover:-translate-y-0.5 hover:shadow-md hover:ring-primary/20">
      <Link
        href={adminProjectPath(project.id)}
        className="relative block focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/45"
      >
        <ProjectSiteThumbnail
          project={thumbPick}
          variant="card"
          deferUntilVisible
          className="rounded-none border-b border-border/50"
        />
      </Link>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <div className="min-w-0">
          <Link
            href={adminProjectPath(project.id)}
            className={cn(adminLinkAccentClass, "line-clamp-2 text-base font-semibold leading-snug")}
          >
            {project.name}
          </Link>
          <p
            className="mt-1 truncate text-xs text-muted-foreground"
            title={project.ownerEmail}
          >
            {project.ownerEmail}
          </p>
        </div>
        <div className="mt-auto flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
          <span className="rounded-md bg-muted/70 px-2 py-0.5 font-semibold capitalize text-foreground">
            {project.status}
          </span>
          <span className="min-w-0 truncate" title={project.subdomain ?? undefined}>
            {project.subdomain ?? "—"}
          </span>
        </div>
        <time
          className="text-[11px] tabular-nums text-muted-foreground"
          dateTime={project.createdAt.toISOString()}
        >
          {project.createdAt.toLocaleString()}
        </time>
      </div>
    </article>
  )
}
