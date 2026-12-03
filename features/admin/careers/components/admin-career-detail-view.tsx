import Link from "next/link"
import { notFound } from "next/navigation"

import { AdminPage, AdminPageHeader, adminButtonSecondaryClass } from "@/features/admin/ui"
import { AdminCareerEditForm } from "./admin-career-edit-form"
import { AdminCareerDeleteButton } from "./admin-career-delete-button"
import { getCareerPostingDetailForAdmin } from "@/server/admin/careers"
import { listActiveFormTemplatesForAdmin } from "@/server/admin/form-templates"
import { routes } from "@/config/routes"
import { cn } from "@/shared/lib/utils"

type Props = { postingId: string }

export async function AdminCareerDetailView({ postingId }: Props) {
  const [posting, formTemplates] = await Promise.all([
    getCareerPostingDetailForAdmin(postingId),
    listActiveFormTemplatesForAdmin(),
  ])
  if (!posting) notFound()

  return (
    <AdminPage size="default">
      <AdminPageHeader
        eyebrow="Careers"
        title={posting.title}
        description={`${posting.department} · ${posting.location} · ${posting.type}`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={routes.admin.careers}
              className={cn(adminButtonSecondaryClass, "text-center no-underline hover:no-underline")}
            >
              All postings
            </Link>
            <AdminCareerDeleteButton postingId={posting.id} title={posting.title} />
          </div>
        }
      />
      <AdminCareerEditForm posting={posting} formTemplates={formTemplates} />
    </AdminPage>
  )
}
