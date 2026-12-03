import { notFound } from "next/navigation"

import { AdminProjectDetailView } from "@/features/admin/projects/components/admin-project-detail-view"
import { listBuildJobsForProjectForAdmin } from "@/server/admin/build-jobs"
import { isUuidString } from "@/server/admin/ids"
import { getProjectDetailForAdmin } from "@/server/admin/projects"
import { searchParamString } from "../../lib/search-params"

export const dynamic = "force-dynamic"

export default async function AdminProjectDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ projectId: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const { projectId } = await params
  const sp = await searchParams
  if (!isUuidString(projectId)) notFound()

  const [project, builds] = await Promise.all([
    getProjectDetailForAdmin(projectId),
    listBuildJobsForProjectForAdmin({
      projectId,
      page: searchParamString(sp, "page") ?? null,
    }),
  ])
  if (!project) notFound()
  return <AdminProjectDetailView project={project} builds={builds} />
}
