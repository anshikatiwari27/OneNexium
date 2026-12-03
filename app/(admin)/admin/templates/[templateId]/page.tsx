import { notFound } from "next/navigation"

import { AdminTemplateDetailView } from "@/features/admin/templates/components/admin-template-detail-view"
import { isUuidString } from "@/server/admin/ids"
import { getWorkspaceTemplateDetailForAdmin } from "@/server/admin/templates"

export const dynamic = "force-dynamic"

export default async function AdminTemplateDetailPage({
  params,
}: {
  params: Promise<{ templateId: string }>
}) {
  const { templateId } = await params
  if (!isUuidString(templateId)) notFound()
  const template = await getWorkspaceTemplateDetailForAdmin(templateId)
  if (!template) notFound()
  return <AdminTemplateDetailView template={template} />
}
