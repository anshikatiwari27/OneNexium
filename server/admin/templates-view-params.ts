import { ADMIN_LIST_DEFAULT_PAGE_SIZE } from "@/server/admin/types"

export const ADMIN_TEMPLATE_GRID_PAGE_SIZE = 12

export const ADMIN_TEMPLATES_VIEW_MODES = ["grid", "list"] as const

export type AdminTemplatesViewMode = (typeof ADMIN_TEMPLATES_VIEW_MODES)[number]

/** Default: grid (cards with preview). `view=list` is the table. */
export function parseAdminTemplatesView(raw: string | null | undefined): AdminTemplatesViewMode {
  return raw === "list" ? "list" : "grid"
}

export function adminTemplatesPageSize(view: AdminTemplatesViewMode): number {
  return view === "grid" ? ADMIN_TEMPLATE_GRID_PAGE_SIZE : ADMIN_LIST_DEFAULT_PAGE_SIZE
}

export function adminTemplatesPageSizeParam(view: AdminTemplatesViewMode): string {
  return String(adminTemplatesPageSize(view))
}
