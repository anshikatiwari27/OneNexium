"use client"

import { lazy, Suspense } from "react"

import type { SidebarItemId } from "@/features/project-editor/lib/panel-layout"
import { PanelLoadingRows } from "./_shared/panel-shell"

const VisualEditorPanel = lazy(() => import("./visual-editor-panel"))
const PagesPanel = lazy(() => import("./pages-panel"))
const ComponentsPanel = lazy(() => import("./components-panel"))
const AssetsPanel = lazy(() => import("./assets-panel"))
const UsersAuthPanel = lazy(() => import("./users-auth-panel"))
const CommercePanel = lazy(() => import("./commerce-panel"))
const SectionsPanel = lazy(() => import("./sections-panel"))
const DomainsPanel = lazy(() => import("./domains-panel"))
const SettingsPanel = lazy(() => import("./settings-panel"))

export default function PanelContainer({
  activeItem,
  projectId,
}: {
  activeItem: SidebarItemId
  projectId: string
}) {
  const fallback = (
    <div className="flex h-full w-full shrink-0 flex-col border-r border-border/60 bg-card lg:w-[320px]">
      <PanelLoadingRows rows={6} />
    </div>
  )

  const render = () => {
    switch (activeItem) {
      case "visual-editor":
        return <VisualEditorPanel projectId={projectId} />
      case "pages":
        return <PagesPanel projectId={projectId} />
      case "components":
        return <ComponentsPanel projectId={projectId} />
      case "assets":
        return <AssetsPanel projectId={projectId} />
      case "users-auth":
        return <UsersAuthPanel projectId={projectId} />
      case "commerce":
        return <CommercePanel projectId={projectId} />
      case "sections":
        return <SectionsPanel projectId={projectId} />
      case "domains":
        return <DomainsPanel projectId={projectId} />
      case "settings":
        return <SettingsPanel projectId={projectId} />
      default:
        return null
    }
  }

  return <Suspense fallback={fallback}>{render()}</Suspense>
}
