import { AdminBuildJobsView } from "@/features/admin/build-jobs"

import { searchParamString } from "../lib/search-params"

export const dynamic = "force-dynamic"

export default async function AdminBuildJobsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const sp = await searchParams
  return (
    <AdminBuildJobsView
      q={searchParamString(sp, "q") ?? null}
      status={searchParamString(sp, "status") ?? null}
      page={searchParamString(sp, "page") ?? null}
    />
  )
}
