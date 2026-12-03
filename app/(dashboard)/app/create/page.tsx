import { Suspense } from "react"

import CreateProjectPage from "@/features/workspace/create-project-page"
import { PageLoading } from "@/shared/components/workspace-ui"

export default function AppCreateProjectPage() {
  return (
    <Suspense fallback={<PageLoading variant="panel" width="hero" />}>
      <CreateProjectPage />
    </Suspense>
  )
}
