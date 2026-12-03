import { AdminProjectsView } from "@/features/admin/projects"
import { parseAdminProjectsView } from "@/server/admin/projects-view-params"

import { searchParamString } from "../lib/search-params"
export const dynamic = "force-dynamic"

export default async function AdminProjectsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const sp = await searchParams
  const view = parseAdminProjectsView(searchParamString(sp, "view"))
  return (
    <AdminProjectsView
      q={searchParamString(sp, "q") ?? null}
      page={searchParamString(sp, "page") ?? null}
      view={view}
    />
  )
}
