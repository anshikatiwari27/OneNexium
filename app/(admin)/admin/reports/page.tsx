import { AdminReportsView } from "@/features/admin/reports"

import { searchParamString } from "../lib/search-params"

export const dynamic = "force-dynamic"

export default async function AdminReportsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const sp = await searchParams
  const days = searchParamString(sp, "days") ?? null
  return <AdminReportsView days={days} />
}
