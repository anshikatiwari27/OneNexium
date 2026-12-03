import { AdminBlogPostsView } from "@/features/admin/blog"

import { searchParamString } from "../../lib/search-params"

export const dynamic = "force-dynamic"

export default async function AdminMarketingBlogPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const sp = await searchParams
  return (
    <AdminBlogPostsView
      q={searchParamString(sp, "q") ?? null}
      page={searchParamString(sp, "page") ?? null}
      status={searchParamString(sp, "status") ?? null}
    />
  )
}
