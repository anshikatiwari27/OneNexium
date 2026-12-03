"use client"

import { useRouter } from "next/navigation"
import { AnimatePresence, motion } from "motion/react"
import {
  Plus,
  Search,
  Globe,
  Lock,
  MoreHorizontal,
  Trash2,
  ExternalLink,
  FolderOpen,
  Share2,
  Crown,
  Pencil,
  Eye,
} from "lucide-react"
import { useDeferredValue, useMemo, useState } from "react"
import { formatDistanceToNow } from "date-fns"
import { toast } from "sonner"

import { routes } from "@/config/routes"
import {
  useProjectWorkspaceRollup,
  useRemoveProject,
  useWorkspaceProjectsPageInfinite,
} from "@/features/workspace/store"
import type { WorkspaceProjectsPageFilters } from "@/features/workspace/query-keys"
import type { WorkspaceProject } from "@/features/workspace/types"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/shared/components/ui/empty"
import TeamDialog from "@/shared/components/team-dialog"
import {
  PageShell,
  PageHeader,
  PrimaryAction,
  PageLoading,
  WorkspaceQuickActions,
} from "@/shared/components/workspace-ui"
import { Button } from "@/shared/components/ui/button"
import { ProjectSiteThumbnail } from "@/features/workspace/components/project-site-thumbnail"

type ProjectWithRole = WorkspaceProject

const ROLE_ICON_MAP = {
  owner: Crown,
  editor: Pencil,
  viewer: Eye,
} as const

function ProjectCard({
  project,
  index,
  onShare,
}: {
  project: ProjectWithRole
  index: number
  onShare: () => void
}) {
  const [menuOpen, setMenuOpen] = useState(false)
  const removeProject = useRemoveProject()
  const router = useRouter()

  const handleDelete = async () => {
    setMenuOpen(false)
    try {
      await removeProject(project._id)
      toast.success("Project deleted")
    } catch {
      toast.error("Failed to delete project")
    }
  }

  const handleOpen = () => {
    router.push(`/project/${project._id}`)
  }

  const timeAgo = formatDistanceToNow(new Date(project.lastEditedAt), {
    addSuffix: true,
  })

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.04, duration: 0.4 }}
      className="group relative cursor-pointer overflow-hidden rounded-2xl border border-border/60 bg-card shadow-[var(--nx-card-shadow)] transition-shadow hover:shadow-[var(--nx-card-shadow-hover)]"
      onClick={handleOpen}
    >
      <ProjectSiteThumbnail project={project} variant="card" />

      <div className="p-5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <h3 className="truncate text-sm font-semibold text-foreground">
              {project.name}
            </h3>
            <p className="mt-0.5 truncate text-xs text-muted-foreground">
              Edited {timeAgo}
            </p>
          </div>

          <div className="relative">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                setMenuOpen(!menuOpen)
              }}
              className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-muted-foreground opacity-0 transition-all hover:bg-accent hover:text-foreground group-hover:opacity-100"
            >
              <MoreHorizontal className="h-4 w-4" />
            </button>

            {menuOpen ? (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={(e) => {
                    e.stopPropagation()
                    setMenuOpen(false)
                  }}
                />
                <div className="absolute right-0 top-8 z-50 w-40 rounded-xl border border-border bg-popover py-1 shadow-lg">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      handleOpen()
                      setMenuOpen(false)
                    }}
                    className="flex w-full cursor-pointer items-center gap-2.5 px-3 py-2 text-sm text-foreground/70 transition-colors hover:bg-accent"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Open
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      onShare()
                      setMenuOpen(false)
                    }}
                    className="flex w-full cursor-pointer items-center gap-2.5 px-3 py-2 text-sm text-foreground/70 transition-colors hover:bg-accent"
                  >
                    <Share2 className="h-3.5 w-3.5" />
                    Share
                  </button>
                  {project._teamRole === "owner" ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        handleDelete()
                      }}
                      className="flex w-full cursor-pointer items-center gap-2.5 px-3 py-2 text-sm text-destructive transition-colors hover:bg-destructive/10"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete
                    </button>
                  ) : null}
                </div>
              </>
            ) : null}
          </div>
        </div>

        <div className="mt-4 flex items-center gap-2 border-t border-border pt-4">
          <div className="flex items-center gap-1 rounded-full border border-border px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
            {project.visibility === "public" ? (
              <Globe className="h-3 w-3" />
            ) : (
              <Lock className="h-3 w-3" />
            )}
            {project.visibility === "public" ? "Public" : "Private"}
          </div>

          {project._teamRole !== "owner" ? (
            <div className="flex items-center gap-1 rounded-full border border-border px-2 py-0.5 text-[10px] font-medium capitalize text-muted-foreground">
              {(() => {
                const Icon = ROLE_ICON_MAP[project._teamRole]
                return <Icon className="h-3 w-3" />
              })()}
              <span>{project._teamRole}</span>
            </div>
          ) : null}

          <span
            className={`ml-auto rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
              project.status === "active"
                ? "border-foreground/10 bg-foreground/5 text-foreground/80"
                : project.status === "generating"
                  ? "border-foreground/8 bg-foreground/[0.03] text-foreground/60"
                  : "border-border bg-muted text-muted-foreground"
            }`}
          >
            {project.status}
          </span>
        </div>
      </div>
    </motion.div>
  )
}

export default function DashboardProjectsPage() {
  const rollup = useProjectWorkspaceRollup()
  const [shareTarget, setShareTarget] = useState<{ id: string; name: string } | null>(
    null,
  )
  const [search, setSearch] = useState("")
  const [filter, setFilter] = useState<
    "all" | "active" | "archived" | "shared"
  >("all")

  const deferredSearch = useDeferredValue(search.trim())

  const pageFilters = useMemo((): WorkspaceProjectsPageFilters => {
    if (filter === "shared") {
      return { search: deferredSearch, status: "all", scope: "shared" }
    }
    return {
      search: deferredSearch,
      status: filter,
      scope: "all",
    }
  }, [deferredSearch, filter])

  const {
    projects: pagedProjects,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isPending,
  } = useWorkspaceProjectsPageInfinite(pageFilters)

  if (rollup === undefined || (isPending && pagedProjects === undefined)) {
    return <PageLoading variant="grid" />
  }

  const typedProjects: ProjectWithRole[] = pagedProjects ?? []
  const sharedCount = rollup.sharedWithYou
  const totalCount = rollup.total
  const filtered = typedProjects

  return (
    <PageShell>
      <PageHeader
        eyebrow={{ icon: FolderOpen, label: "Projects" }}
        title="Your projects"
        description={
          <>
            {totalCount} project
            {totalCount !== 1 ? "s" : ""} in your workspace
            {sharedCount > 0 ? (
              <span className="ml-1">({sharedCount} shared with you)</span>
            ) : null}
          </>
        }
        actions={
          <PrimaryAction icon={Plus} href={routes.platform.create}>
            New project
          </PrimaryAction>
        }
      />

      <WorkspaceQuickActions preset="projects" />

      {totalCount > 0 ? (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="mb-8 flex flex-wrap items-center gap-3"
        >
          <div className="relative min-w-[200px] flex-1">
            <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search projects..."
              className="w-full rounded-xl border border-border bg-card py-2.5 pl-11 pr-4 text-sm text-foreground shadow-sm outline-none transition-colors placeholder:text-muted-foreground/50 focus:border-foreground/20"
            />
          </div>

          <div className="flex h-10 items-center rounded-xl border border-border p-1 shadow-sm">
            {(
              [
                "all",
                "active",
                "archived",
                ...(sharedCount > 0 ? (["shared"] as const) : []),
              ] as const
            ).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFilter(f)}
                className={`cursor-pointer rounded-lg px-3 py-1 text-xs font-semibold capitalize transition-all ${
                  filter === f
                    ? "bg-background text-foreground shadow-sm"
                    : "text-muted-foreground"
                }`}
              >
                {f}
              </button>
            ))}
          </div>
        </motion.div>
      ) : null}

      {filtered.length === 0 && totalCount > 0 ? (
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Search />
            </EmptyMedia>
            <EmptyTitle>No matching projects</EmptyTitle>
            <EmptyDescription>
              Try adjusting your search or filter
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : filtered.length === 0 && totalCount === 0 ? (
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <FolderOpen />
            </EmptyMedia>
            <EmptyTitle>No projects yet</EmptyTitle>
            <EmptyDescription>
              Create your first project to get started
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <PrimaryAction icon={Plus} href={routes.platform.create}>
              Create project
            </PrimaryAction>
          </EmptyContent>
        </Empty>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((project, i) => (
              <ProjectCard
                key={project._id}
                project={project}
                index={i}
                onShare={() =>
                  setShareTarget({ id: project._id, name: project.name })
                }
              />
            ))}
          </div>
          {hasNextPage ? (
            <div className="mt-10 flex justify-center">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="cursor-pointer rounded-xl px-6"
                disabled={isFetchingNextPage}
                onClick={() => fetchNextPage()}
              >
                {isFetchingNextPage ? "Loading…" : "Load more projects"}
              </Button>
            </div>
          ) : null}
        </>
      )}

      <AnimatePresence>
        {shareTarget ? (
          <TeamDialog
            projectId={shareTarget.id}
            projectName={shareTarget.name}
            onClose={() => setShareTarget(null)}
          />
        ) : null}
      </AnimatePresence>
    </PageShell>
  )
}
