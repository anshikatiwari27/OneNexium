import { AdminSettingsView } from "@/features/admin/settings"
import { listFormTemplatesForAdmin, getFormTemplateDetailForAdmin } from "@/server/admin/form-templates"
import { requireAdminForRsc } from "@/server/auth/require-admin"

export const dynamic = "force-dynamic"

async function loadFormTemplateDetail(id: string) {
  "use server"
  await requireAdminForRsc()
  return getFormTemplateDetailForAdmin(id)
}

export default async function AdminSettingsPage() {
  await requireAdminForRsc()
  const formTemplatesData = await listFormTemplatesForAdmin({})

  return (
    <AdminSettingsView
      formTemplatesData={formTemplatesData}
      loadFormTemplateDetail={loadFormTemplateDetail}
    />
  )
}
