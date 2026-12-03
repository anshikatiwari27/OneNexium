import { AdminSubmissionsView } from "@/features/admin/submissions"
import { requireAdminForRsc } from "@/server/auth/require-admin"
import { searchParamString } from "../lib/search-params"

export const dynamic = "force-dynamic"

export default async function AdminSubmissionsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  await requireAdminForRsc()
  const sp = await searchParams
  return (
    <AdminSubmissionsView
      q={searchParamString(sp, "q") ?? null}
      page={searchParamString(sp, "page") ?? null}
      status={searchParamString(sp, "status") ?? null}
      careerPostingId={searchParamString(sp, "careerPostingId") ?? null}
    />
  )
}
