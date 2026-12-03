"use client"

import Link from "next/link"
import { LayoutGrid, List } from "lucide-react"

import { routes } from "@/config/routes"
import { adminButtonSecondaryClass } from "@/features/admin/ui/tokens"
import type { AdminProjectsViewMode } from "@/server/admin/projects-view-params"
import { cn } from "@/shared/lib/utils"

function viewHref(mode: AdminProjectsViewMode, q: string | null | undefined): string {
  const p = new URLSearchParams()
  if (q?.trim()) p.set("q", q.trim())
  if (mode === "list") p.set("view", "list")
  const qs = p.toString()
  return qs ? `${routes.admin.projects}?${qs}` : routes.admin.projects
}

type AdminProjectsViewToggleProps = {
  active: AdminProjectsViewMode
  q: string | null | undefined
}

/**
 * Switches between card grid (default) and table list; preserves search query, resets page client-side by omitting `page` from hrefs.
 */
export function AdminProjectsViewToggle({ active, q }: AdminProjectsViewToggleProps) {
  const gridActive = active === "grid"
  const link = cn(
    adminButtonSecondaryClass,
    "h-10 gap-2 px-3 text-sm font-medium no-underline hover:no-underline",
  )
  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Projects view mode">
      <Link
        href={viewHref("grid", q)}
        scroll={false}
        className={cn(
          link,
          gridActive && "border-primary/45 bg-primary/10 ring-1 ring-primary/25",
        )}
        aria-current={gridActive ? "true" : undefined}
      >
        <LayoutGrid className="h-4 w-4 shrink-0" strokeWidth={2} aria-hidden />
        Grid
      </Link>
      <Link
        href={viewHref("list", q)}
        scroll={false}
        className={cn(
          link,
          !gridActive && "border-primary/45 bg-primary/10 ring-1 ring-primary/25",
        )}
        aria-current={!gridActive ? "true" : undefined}
      >
        <List className="h-4 w-4 shrink-0" strokeWidth={2} aria-hidden />
        List
      </Link>
    </div>
  )
}
