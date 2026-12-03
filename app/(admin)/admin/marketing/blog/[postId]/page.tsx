import { notFound } from "next/navigation"

import { AdminBlogPostDetailView } from "@/features/admin/blog"
import { getBlogPostDetailForAdmin } from "@/server/admin/blog"
import { isUuidString } from "@/server/admin/ids"

export const dynamic = "force-dynamic"

export default async function AdminMarketingBlogPostPage({
  params,
}: {
  params: Promise<{ postId: string }>
}) {
  const { postId } = await params
  if (!isUuidString(postId)) notFound()
  const post = await getBlogPostDetailForAdmin(postId)
  if (!post) notFound()
  return <AdminBlogPostDetailView post={post} />
}
