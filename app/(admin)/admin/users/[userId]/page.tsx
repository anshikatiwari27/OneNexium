import { notFound } from "next/navigation"

import { AdminUserDetailView } from "@/features/admin/users/components/admin-user-detail-view"
import { isUuidString } from "@/server/admin/ids"
import { getUserDetailForAdmin } from "@/server/admin/users"

export const dynamic = "force-dynamic"

export default async function AdminUserDetailPage({
  params,
}: {
  params: Promise<{ userId: string }>
}) {
  const { userId } = await params
  if (!isUuidString(userId)) notFound()
  const user = await getUserDetailForAdmin(userId)
  if (!user) notFound()
  return <AdminUserDetailView user={user} />
}
