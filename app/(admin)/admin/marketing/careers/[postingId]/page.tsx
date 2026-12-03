import { AdminCareerDetailView } from "@/features/admin/careers"

export const dynamic = "force-dynamic"

export default async function AdminMarketingCareerDetailPage({
  params,
}: {
  params: Promise<{ postingId: string }>
}) {
  const { postingId } = await params
  return <AdminCareerDetailView postingId={postingId} />
}
