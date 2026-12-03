import { AdminTemplatesView } from "@/features/admin/templates"
import { parseAdminTemplatesView } from "@/server/admin/templates-view-params"

import { searchParamString } from "../lib/search-params"

export const dynamic = "force-dynamic"

export default async function AdminTemplatesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const sp = await searchParams
  const view = parseAdminTemplatesView(searchParamString(sp, "view"))
  return (
    <AdminTemplatesView
      q={searchParamString(sp, "q") ?? null}
      page={searchParamString(sp, "page") ?? null}
      view={view}
    />
  )
}
