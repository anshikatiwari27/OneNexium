import { ADMIN_LIST_DEFAULT_PAGE_SIZE } from "@/server/admin/types"

export const ADMIN_PROJECT_GRID_PAGE_SIZE = 12

export const ADMIN_PROJECTS_VIEW_MODES = ["grid", "list"] as const

export type AdminProjectsViewMode = (typeof ADMIN_PROJECTS_VIEW_MODES)[number]

/**
 * Default super-admin projects directory view is **grid** (card + site thumbnail).
 * `view=list` selects the dense table.
 */
export function parseAdminProjectsView(
  raw: string | null | undefined,
): AdminProjectsViewMode {
  return raw === "list" ? "list" : "grid"
}

export function adminProjectsPageSize(view: AdminProjectsViewMode): number {
  return view === "grid" ? ADMIN_PROJECT_GRID_PAGE_SIZE : ADMIN_LIST_DEFAULT_PAGE_SIZE
}

export function adminProjectsPageSizeParam(view: AdminProjectsViewMode): string {
  return String(adminProjectsPageSize(view))
}
