import { AdminUsersView } from "@/features/admin/users"
import { parseAdminUsersView } from "@/server/admin/users-view-params"

import { searchParamString } from "../lib/search-params"

export const dynamic = "force-dynamic"

export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const sp = await searchParams
  const view = parseAdminUsersView(searchParamString(sp, "view"))
  return (
    <AdminUsersView
      q={searchParamString(sp, "q") ?? null}
      page={searchParamString(sp, "page") ?? null}
      view={view}
    />
  )
}
