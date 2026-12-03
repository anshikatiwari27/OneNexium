import { AdminCareersView } from "@/features/admin/careers"

import { searchParamString } from "../../lib/search-params"

export const dynamic = "force-dynamic"

export default async function AdminMarketingCareersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const sp = await searchParams
  return (
    <AdminCareersView
      q={searchParamString(sp, "q") ?? null}
      page={searchParamString(sp, "page") ?? null}
      status={searchParamString(sp, "status") ?? null}
    />
  )
}
