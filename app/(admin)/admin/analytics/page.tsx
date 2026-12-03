import { AdminAnalyticsView } from "@/features/admin/analytics"

import { searchParamString } from "../lib/search-params"

export const dynamic = "force-dynamic"

export default async function AdminAnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const sp = await searchParams
  const range = searchParamString(sp, "range") ?? null
  return <AdminAnalyticsView range={range} />
}
