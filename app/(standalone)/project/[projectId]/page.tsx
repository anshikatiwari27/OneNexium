import { notFound, redirect } from "next/navigation"

import { auth } from "@/auth"
import { routes } from "@/config/routes"
import ProjectEditor from "@/features/project-editor/components/ProjectEditor"

type ProjectEditorPageProps = {
  params: Promise<{ projectId: string }>
}

/** DB uses UUID primary keys for projects — reject junk early so APIs never see malformed ids. */
const PROJECT_ID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

/** Behind Cloudflare → ALB; avoid static/RSC edge cases for authenticated workspace shell. */
export const dynamic = "force-dynamic"

/** Standalone project workspace (no dashboard chrome), matching the Vite app shell. */
export default async function ProjectEditorPage({
  params,
}: ProjectEditorPageProps) {
  const { projectId } = await params
  const id = projectId?.trim()
  if (!id || !PROJECT_ID_RE.test(id)) {
    notFound()
  }

  let session
  try {
    session = await auth()
  } catch (err) {
    console.error("[project-editor] auth() failed:", err)
    redirect(
      `${routes.auth.login}?callbackUrl=${encodeURIComponent(`/project/${id}`)}`,
    )
  }

  if (!session?.user) {
    redirect(
      `${routes.auth.login}?callbackUrl=${encodeURIComponent(`/project/${id}`)}`,
    )
  }

  return <ProjectEditor projectId={id} />
}
