import { ADMIN_LIST_DEFAULT_PAGE_SIZE } from "@/server/admin/types"

export const ADMIN_USER_GRID_PAGE_SIZE = 12

export const ADMIN_USERS_VIEW_MODES = ["grid", "list"] as const

export type AdminUsersViewMode = (typeof ADMIN_USERS_VIEW_MODES)[number]

/**
 * Default super-admin users directory is **grid** (card + round avatar). `view=list` is the table.
 */
export function parseAdminUsersView(raw: string | null | undefined): AdminUsersViewMode {
  return raw === "list" ? "list" : "grid"
}

export function adminUsersPageSize(view: AdminUsersViewMode): number {
  return view === "grid" ? ADMIN_USER_GRID_PAGE_SIZE : ADMIN_LIST_DEFAULT_PAGE_SIZE
}

export function adminUsersPageSizeParam(view: AdminUsersViewMode): string {
  return String(adminUsersPageSize(view))
}
