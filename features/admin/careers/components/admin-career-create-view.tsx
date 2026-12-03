import { AdminPage, AdminPageHeader } from "@/features/admin/ui"
import { listActiveFormTemplatesForAdmin } from "@/server/admin/form-templates"
import { AdminCareerCreateForm } from "./admin-career-create-form"

export async function AdminCareerCreateView() {
  const formTemplates = await listActiveFormTemplatesForAdmin()

  return (
    <AdminPage size="default">
      <AdminPageHeader
        eyebrow="Careers"
        title="New job posting"
        description="Fill in the details below. Set status to Published when ready to go live on /careers."
      />
      <AdminCareerCreateForm formTemplates={formTemplates} />
    </AdminPage>
  )
}
