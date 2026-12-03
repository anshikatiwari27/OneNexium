import { notFound } from "next/navigation"

import { AdminSubmissionDetailView } from "@/features/admin/submissions"
import { getFormSubmissionDetailForAdmin } from "@/server/admin/form-submissions"
import { requireAdminForRsc } from "@/server/auth/require-admin"

export const dynamic = "force-dynamic"

export default async function AdminSubmissionDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  await requireAdminForRsc()
  const { id } = await params
  const submission = await getFormSubmissionDetailForAdmin(id)
  if (!submission) notFound()

  return <AdminSubmissionDetailView submission={submission} />
}
