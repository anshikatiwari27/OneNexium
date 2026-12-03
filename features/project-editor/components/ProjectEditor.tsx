"use client"

import { lazy, Suspense, useState } from "react"
import { useSession } from "next-auth/react"
import { useRouter, useSearchParams } from "next/navigation"
import { motion } from "motion/react"
import { routes } from "@/config/routes"
import { useWorkspaceProject } from "@/features/workspace/store"
import { Button } from "@/shared/components/ui/button"
import { Skeleton } from "@/shared/components/ui/skeleton"
import type { WorkspaceProject } from "@/features/workspace/types"
import EditorNavbar from "./EditorNavbar"
import Sidebar from "./Sidebar"
import PanelContainer from "../panels/PanelContainer"
import {
  getPanelLayout,
  type SidebarItemId,
} from "../lib/panel-layout"
import { PUBLISH_FLOW_ENTRY_SIDEBAR_ID } from "../lib/publish-destination"
import { EditorStreamProvider } from "../context/editor-stream-context"
import { PublishConfirmDialog } from "./PublishConfirmDialog"

const EditorChat = lazy(() => import("./EditorChat"))
const EditorPreview = lazy(() => import("./EditorPreview"))

/**
 * Preview-only stand-in while `getProject` is in flight. The AI / first-build
 * copy lives in `EditorChat`, not in the global chrome. `bootstrap` nudges the
 * preview into a "working" phase so the empty preview matches a first build.
 */
function workspaceProjectPlaceholder(
  projectId: string,
  kind: "bootstrap" | "loading",
): WorkspaceProject {
  return {
    _id: projectId,
    name: "…",
    description: "",
    prompt: "",
    visibility: "private",
    status: kind === "bootstrap" ? "generating" : "active",
    lastEditedAt: 0,
    _teamRole: "owner",
    productionUrl: null,
    previewUrl: null,
    subdomain: null,
    previewBuildJobId: null,
    liveBuildJobId: null,
  }
}

function ProjectLoadingShell() {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.4, ease: "easeOut" }}
      className="flex h-[100dvh] overflow-hidden bg-[var(--nx-workspace-canvas)]"
    >
      {/* Sidebar skeleton */}
      <div className="hidden w-[240px] shrink-0 flex-col border-r border-white/[0.06] bg-[#0f0f11] lg:flex">
        <div className="flex h-14 items-center px-4">
          <Skeleton className="h-3 w-20 rounded bg-white/[0.06]" />
        </div>
        <div className="flex flex-col gap-1 px-3 py-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-9 w-full rounded-lg bg-white/[0.04]" />
          ))}
        </div>
      </div>

      {/* Main content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex h-12 shrink-0 items-center gap-3 border-b border-border/60 bg-[var(--nx-topbar-bg)] px-3 backdrop-blur-xl backdrop-saturate-150 sm:h-14 sm:px-4">
          <Skeleton className="h-9 w-9 rounded-xl" />
          <div className="hidden h-5 w-px shrink-0 bg-border/70 sm:block" aria-hidden />
          <Skeleton className="h-5 w-32 rounded-md sm:w-40" />
          <Skeleton className="ml-auto h-9 w-24 rounded-xl sm:w-28" />
        </div>
        <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row">
          <div
            className="pointer-events-none absolute inset-0 bg-[image:var(--nx-workspace-veil)]"
            aria-hidden
          />
          <div className="relative z-[1] flex h-[38vh] min-h-[260px] shrink-0 flex-col border-b border-border/60 bg-card lg:h-auto lg:min-h-0 lg:w-[min(400px,38vw)] lg:min-w-[300px] lg:max-w-[440px] lg:border-b-0 lg:border-r">
            <Skeleton className="h-12 shrink-0 rounded-none border-b border-border/50" />
            <div className="flex flex-1 flex-col gap-3 p-4">
              <Skeleton className="h-16 w-full rounded-xl" />
              <Skeleton className="h-16 w-full rounded-xl" />
              <Skeleton className="h-20 w-4/5 rounded-xl" />
            </div>
          </div>
          <div className="relative z-[1] flex min-h-0 flex-1 flex-col bg-muted/10">
            <Skeleton className="h-12 shrink-0 border-b border-border/60 bg-[var(--nx-topbar-bg)] backdrop-blur-xl" />
            <div className="flex flex-1 items-start justify-center p-4 sm:p-6">
              <Skeleton className="h-full min-h-[280px] w-full max-w-5xl rounded-2xl" />
            </div>
          </div>
        </div>
      </div>
    </motion.div>
  )
}

export default function ProjectEditor({ projectId }: { projectId: string }) {
  const router = useRouter()
  const { status: sessionStatus } = useSession()
  const searchParams = useSearchParams()
  const project = useWorkspaceProject(projectId)
  const [activeItem, setActiveItem] = useState<SidebarItemId>("ai-editor")
  const [showPublishDialog, setShowPublishDialog] = useState(false)
  const [sidebarMobileOpen, setSidebarMobileOpen] = useState(false)
  const layout = getPanelLayout(activeItem)

  const isBootstrapPath = searchParams.get("bootstrap") === "1"

  if (sessionStatus === "loading") {
    return <ProjectLoadingShell />
  }

  if (project === null) {
    return (
      <div className="flex min-h-[100dvh] flex-col items-center justify-center gap-4 bg-[var(--nx-workspace-canvas)] px-6">
        <div
          className="pointer-events-none fixed inset-0 bg-[image:var(--nx-workspace-veil)]"
          aria-hidden
        />
        <motion.div
          initial={{ opacity: 0, y: 16, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="relative z-[1] w-full max-w-md rounded-2xl border border-border/60 bg-card p-8 text-center shadow-[var(--nx-card-shadow)]"
        >
          <p className="font-heading text-lg font-semibold text-foreground">
            Project not found
          </p>
          <p className="mt-2 text-sm text-muted-foreground">
            It may have been removed or you don&apos;t have access.
          </p>
          <Button
            type="button"
            variant="default"
            className="mt-6 rounded-xl"
            onClick={() => router.push(routes.platform.projects)}
          >
            Back to projects
          </Button>
        </motion.div>
      </div>
    )
  }

  const previewProject: WorkspaceProject =
    project === undefined
      ? workspaceProjectPlaceholder(
          projectId,
          isBootstrapPath ? "bootstrap" : "loading",
        )
      : project

  return (
    <EditorStreamProvider>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.35, ease: "easeOut" }}
        className="flex h-[100dvh] overflow-hidden bg-[var(--nx-workspace-canvas)]"
      >
        <Sidebar
          activeItem={activeItem}
          onItemClick={setActiveItem}
          mobileOpen={sidebarMobileOpen}
          onMobileOpenChange={setSidebarMobileOpen}
        />

        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          <EditorNavbar
            projectId={projectId}
            project={project}
            onPublish={() => setActiveItem(PUBLISH_FLOW_ENTRY_SIDEBAR_ID)}
            onPublishPreview={() => setShowPublishDialog(true)}
            onMenuToggle={() => setSidebarMobileOpen(true)}
          />
          <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row">
            <div
              className="pointer-events-none absolute inset-0 bg-[image:var(--nx-workspace-veil)]"
              aria-hidden
            />
            <div className="relative z-[1] flex min-h-0 min-w-0 flex-1 flex-col lg:flex-row">
              {layout.showPanelColumn ? (
                <div className="flex h-auto max-h-[min(42vh,360px)] min-h-0 w-full shrink-0 flex-col overflow-hidden lg:h-full lg:max-h-none lg:w-auto">
                  <PanelContainer activeItem={activeItem} projectId={projectId} />
                </div>
              ) : null}
              {layout.showChat ? (
                <Suspense fallback={null}>
                  <EditorChat projectId={projectId} />
                  <div
                    className="hidden shrink-0 bg-gradient-to-b from-transparent via-border/70 to-transparent lg:block lg:w-px"
                    aria-hidden
                  />
                </Suspense>
              ) : null}
              {layout.showPreview ? (
                <Suspense fallback={null}>
                  <EditorPreview
                    project={previewProject}
                    editMode={layout.previewEditMode}
                  />
                </Suspense>
              ) : null}
            </div>
          </div>
        </div>
      </motion.div>

      <PublishConfirmDialog
        open={showPublishDialog}
        onOpenChange={setShowPublishDialog}
        projectId={projectId}
        previewUrl={previewProject.previewUrl}
        onPublished={() => setShowPublishDialog(false)}
      />
    </EditorStreamProvider>
  )
}
