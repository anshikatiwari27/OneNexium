import Link from "next/link"

import {
  AdminPage,
  AdminPageHeader,
  AdminPanel,
  adminLinkAccentClass,
} from "@/features/admin/ui"
import { routes } from "@/config/routes"

import { AdminTemplateCreateForm } from "./admin-template-create-form"

export function AdminTemplateCreateView() {
  return (
    <AdminPage size="wide">
      <AdminPageHeader
        title="New workspace template"
        description="Creates a `workspace_templates` row: slug, prompts, and gallery metadata. Coordinate slug and published state with catalog expectations."
        action={
          <Link href={routes.admin.templates} className={adminLinkAccentClass}>
            ← Back to directory
          </Link>
        }
      />

      <AdminPanel title="Template fields">
        <AdminTemplateCreateForm />
      </AdminPanel>
    </AdminPage>
  )
}
