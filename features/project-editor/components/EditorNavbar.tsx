"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import Image from "next/image"
import { AnimatePresence, motion } from "motion/react"
import {
  ArrowLeft,
  Pencil,
  Check,
  X,
  Globe,
  Lock,
  Share2,
  Rocket,
  Download,
  Menu,
} from "lucide-react"
import { toast } from "sonner"
import { routes } from "@/config/routes"
import { BRAND_GRADIENT, LOGO_URL } from "@/shared/lib/brand"
import type { WorkspaceProject } from "@/features/workspace/types"
import { useRenameProject } from "@/features/workspace/store"
import { useDownloadProject } from "@/features/project-editor/lib/project-panel-hooks"
import TeamDialog from "@/shared/components/team-dialog"

export default function EditorNavbar({
  projectId,
  project,
  onPublish,
  onPublishPreview,
  onMenuToggle,
}: {
  projectId: string
  project: WorkspaceProject | undefined
  /** Root wiring: e.g. open the PUBLISH → Domains panel (see `publish-destination.ts`). */
  onPublish: () => void
  /** Opens the publish confirm dialog when a preview is ready. */
  onPublishPreview?: () => void
  /** Opens the mobile sidebar drawer. */
  onMenuToggle?: () => void
}) {
  const router = useRouter()
  const renameProject = useRenameProject()
  const download = useDownloadProject(projectId)
  const [isRenaming, setIsRenaming] = useState(false)
  const [nameInput, setNameInput] = useState(() => project?.name ?? "")
  const [teamOpen, setTeamOpen] = useState(false)

  useEffect(() => {
    if (project) setNameInput(project.name)
  }, [project])

  const handleRename = async () => {
    if (!project) return
    const trimmed = nameInput.trim()
    if (!trimmed) {
      toast.error("Project name cannot be empty")
      return
    }
    try {
      await renameProject(projectId, trimmed)
      setIsRenaming(false)
      toast.success("Project renamed")
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to rename")
    }
  }

  return (
    <>
      <motion.header
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
        className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-border/60 bg-[var(--nx-topbar-bg)] px-2 backdrop-blur-xl backdrop-saturate-150 sm:h-14 sm:gap-3 sm:px-4"
      >
        <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-2">
          {onMenuToggle ? (
            <button
              type="button"
              onClick={onMenuToggle}
              className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-transparent text-muted-foreground transition-colors hover:border-border/60 hover:bg-card/90 hover:text-foreground lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-4 w-4" />
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => router.push(routes.platform.projects)}
            className="hidden h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-transparent text-muted-foreground transition-colors hover:border-border/60 hover:bg-card/90 hover:text-foreground sm:flex"
            title="Back to projects"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>

          <div className="hidden h-5 w-px shrink-0 bg-border/70 sm:block" />

          <div className="hidden min-w-0 items-center gap-2 sm:flex">
            <Image
              src={LOGO_URL}
              alt="OneNexium"
              width={160}
              height={40}
              className="h-5 w-auto max-w-[min(120px,32vw)] shrink-0 object-contain object-left"
              priority
              unoptimized
            />
            <div className="min-w-0">
              <div className="mb-0.5 flex items-center gap-1.5 text-[color:var(--nx-violet)]">
                <span
                  className="h-1 w-1 shrink-0 rounded-full bg-[color:var(--nx-violet)]"
                  aria-hidden
                />
                <span className="text-[10px] font-semibold uppercase tracking-[0.2em]">
                  Studio
                </span>
              </div>
              <p className="truncate text-[10px] font-medium text-muted-foreground">
                Build with AI
              </p>
            </div>
          </div>

          <div className="hidden h-5 w-px shrink-0 bg-border/70 md:block" />

          {!project ? (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="min-w-0 max-w-[min(260px,50vw)] truncate font-heading text-sm font-semibold text-muted-foreground"
            >
              Loading project…
            </motion.div>
          ) : isRenaming ? (
            <motion.div
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.2 }}
              className="flex min-w-0 max-w-[min(100%,280px)] items-center gap-1 sm:max-w-[min(100%,320px)]"
            >
              <input
                type="text"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") void handleRename()
                  if (e.key === "Escape") {
                    setNameInput(project.name)
                    setIsRenaming(false)
                  }
                }}
                className="min-w-0 flex-1 rounded-xl border border-border/70 bg-muted/40 px-2.5 py-1.5 font-heading text-sm font-semibold text-foreground outline-none transition-shadow focus:border-[var(--nx-nav-active-border)] focus:ring-2 focus:ring-[var(--nx-nav-active-bg)]"
                autoFocus
              />
              <button
                type="button"
                onClick={() => void handleRename()}
                className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-green-600 transition-colors hover:bg-muted"
                aria-label="Save name"
              >
                <Check className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setNameInput(project.name)
                  setIsRenaming(false)
                }}
                className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                aria-label="Cancel rename"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </motion.div>
          ) : (
            <button
              type="button"
              onClick={() => {
                setNameInput(project.name)
                setIsRenaming(true)
              }}
              className="group flex min-w-0 max-w-[min(160px,42vw)] cursor-pointer items-center gap-2 rounded-xl border border-transparent px-2 py-1.5 transition-colors hover:border-border/50 hover:bg-card/90 sm:max-w-[min(260px,36vw)] md:max-w-[min(320px,32vw)]"
            >
              <span className="truncate font-heading text-sm font-semibold tracking-tight text-foreground">
                {project.name}
              </span>
              <Pencil className="h-3 w-3 shrink-0 text-muted-foreground/50 transition-colors group-hover:text-muted-foreground" />
            </button>
          )}

          {project ? (
            <span
              className="ml-0.5 flex shrink-0 items-center rounded-lg border border-border/60 bg-muted/35 px-1.5 py-0.5 text-muted-foreground"
              title={project.visibility === "public" ? "Public" : "Private"}
            >
              {project.visibility === "public" ? (
                <Globe className="h-3 w-3" />
              ) : (
                <Lock className="h-3 w-3" />
              )}
            </span>
          ) : null}
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            disabled={!project || download.isPending}
            title={download.isPending ? "Preparing download…" : "Download code"}
            onClick={() => {
              if (!project) return
              download.mutate(undefined, {
                onSuccess: () => toast.success("Download started"),
                onError: (err) => toast.error(err.message),
              })
            }}
            className="hidden h-8 w-8 cursor-pointer items-center justify-center rounded-xl border border-border/60 bg-card/60 text-muted-foreground shadow-sm transition-all hover:border-[var(--nx-nav-active-border)] hover:bg-[var(--nx-nav-pill-bg)] hover:text-foreground enabled:cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 sm:flex"
          >
            <Download className={`h-3.5 w-3.5 ${download.isPending ? "animate-pulse" : ""}`} />
          </button>
          <button
            type="button"
            disabled={!project}
            title={!project ? "Loading project…" : undefined}
            onClick={() => {
              if (!project) return
              setTeamOpen(true)
            }}
            className="flex h-8 cursor-pointer items-center gap-1.5 rounded-xl border border-border/60 bg-card/60 px-2.5 text-xs font-semibold text-muted-foreground shadow-sm transition-all hover:border-[var(--nx-nav-active-border)] hover:bg-[var(--nx-nav-pill-bg)] hover:text-foreground enabled:cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 sm:px-3"
          >
            <Share2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Share</span>
          </button>
          <motion.button
            type="button"
            disabled={!project}
            onClick={() => {
              if (!project) return
              if (project.status === "preview_ready" && onPublishPreview) {
                onPublishPreview()
              } else {
                onPublish()
              }
            }}
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.97 }}
            title={project?.status === "preview_ready" ? "Publish preview to production" : "Connect a domain and go live"}
            aria-label={project?.status === "preview_ready" ? "Publish preview to production" : "Publish — open Domains to connect a live site"}
            className="flex h-8 cursor-pointer items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-white shadow-[var(--nx-shadow-primary-hover)] ring-1 ring-white/15 transition-all hover:opacity-95 enabled:cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 sm:h-9 sm:px-3.5"
            style={{ background: BRAND_GRADIENT }}
          >
            <Rocket className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Publish</span>
          </motion.button>
        </div>
      </motion.header>

      <AnimatePresence>
        {teamOpen && project ? (
          <TeamDialog
            projectId={projectId}
            projectName={project.name}
            onClose={() => setTeamOpen(false)}
          />
        ) : null}
      </AnimatePresence>
    </>
  )
}
