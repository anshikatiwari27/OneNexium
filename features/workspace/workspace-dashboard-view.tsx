"use client"

import { useRouter } from "next/navigation"
import { motion } from "motion/react"
import {
  Plus,
  ArrowRight,
  FolderOpen,
  Users,
  Rocket,
  Globe,
  Zap,
} from "lucide-react"
import { formatDistanceToNow } from "date-fns"

import { routes } from "@/config/routes"
import {
  useProjectWorkspaceRollup,
  useRecentWorkspaceProjects,
  useWorkspaceUser,
} from "@/features/workspace/store"
import type { WorkspaceProject } from "@/features/workspace/types"
import { APP_NAME } from "@/shared/lib/brand"
import {
  PageShell,
  SectionHeading,
  PrimaryAction,
  PageLoading,
  WorkspaceQuickActions,
} from "@/shared/components/workspace-ui"

import InviteNotifications from "@/features/workspace/components/InviteNotifications"
import { ProjectSiteThumbnail } from "@/features/workspace/components/project-site-thumbnail"

function getGreeting(): string {
  const hour = new Date().getHours()
  if (hour < 12) return "Good morning"
  if (hour < 18) return "Good afternoon"
  return "Good evening"
}

function statusStyles(status: WorkspaceProject["status"]): string {
  switch (status) {
    case "active":
      return "border border-[color:var(--success)]/25 bg-[color:var(--success-subtle)] text-[color:var(--success)]"
    case "generating":
      return "border border-[color:var(--info)]/30 bg-[color:var(--info-subtle)] text-[color:var(--info)]"
    default:
      return "border border-border bg-muted text-muted-foreground"
  }
}

const PLATFORM_FEATURES = [
  {
    icon: Zap,
    title: "AI-Powered Builder",
    description: "Describe your idea and watch it come to life in seconds",
  },
  {
    icon: Users,
    title: "Team Collaboration",
    description: "Invite teammates and build together in real time",
  },
  {
    icon: Globe,
    title: "Instant Deploy",
    description: "Go live with one click on our global CDN",
  },
  {
    icon: Rocket,
    title: "Production Ready",
    description: "Ship fast with built-in best practices and optimizations",
  },
] as const

function ProjectRow({
  project,
  index,
}: {
  project: WorkspaceProject
  index: number
}) {
  const router = useRouter()
  const timeAgo = formatDistanceToNow(new Date(project.lastEditedAt), {
    addSuffix: true,
  })

  return (
    <motion.button
      initial={false}
      animate={{ opacity: 1 }}
      transition={{ delay: 0.04 + index * 0.03 }}
      onClick={() => router.push(`/project/${project._id}`)}
      className="group flex w-full cursor-pointer items-center gap-4 rounded-xl px-3 py-3.5 text-left transition-all duration-200 hover:bg-muted/60 hover:shadow-[var(--nx-card-shadow)]"
    >
      <ProjectSiteThumbnail project={project} variant="row" />

      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-foreground">
          {project.name}
        </p>
        <p className="mt-0.5 truncate text-xs text-muted-foreground sm:hidden">
          {timeAgo}
        </p>
      </div>

      <span className="hidden shrink-0 text-xs text-muted-foreground sm:block">
        {timeAgo}
      </span>

      <span
        className={`shrink-0 rounded-lg px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${statusStyles(project.status)}`}
      >
        {project.status}
      </span>

      <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground/40 transition-all duration-200 group-hover:translate-x-0.5 group-hover:text-foreground/60" />
    </motion.button>
  )
}

/**
 * Single workspace hub: invites, greeting, shortcuts, recent work, and
 * lightweight onboarding hints when the workspace is empty.
 */
const RECENT_PROJECT_LIMIT = 8

export default function WorkspaceDashboardView() {
  const user = useWorkspaceUser()
  const rollup = useProjectWorkspaceRollup()
  const recentProjects = useRecentWorkspaceProjects(RECENT_PROJECT_LIMIT)
  const router = useRouter()

  if (user === undefined || rollup === undefined || recentProjects === undefined) {
    return <PageLoading variant="stack" />
  }

  const firstName = user?.name?.split(" ")[0] || "there"
  const userName = user?.name || "there"
  const projectCount = rollup.total

  const description = (
    <>
      Welcome to the {APP_NAME} platform.{" "}
      {projectCount > 0
        ? `You have ${projectCount} project${projectCount !== 1 ? "s" : ""} — pick up below or start something new.`
        : "Create a project and your recent work will appear here."}
    </>
  )

  return (
    <PageShell>
      <InviteNotifications />

      <motion.header
        initial={false}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: "easeOut" }}
        className="mb-10 sm:mb-12"
      >
        <div className="mb-2 flex items-center gap-2 text-xs font-bold tracking-[0.16em] text-primary uppercase">
          <span className="grid h-3 w-3 grid-cols-2 gap-[1px]" aria-hidden>
            <span className="rounded-[1px] bg-primary" />
            <span className="rounded-[1px] bg-primary" />
            <span className="rounded-[1px] bg-primary" />
            <span className="rounded-[1px] bg-primary" />
          </span>
          Dashboard
        </div>

        <h1 className="font-heading text-3xl font-semibold tracking-tight text-foreground capitalize sm:text-4xl">
          {getGreeting()}, {userName}
        </h1>

        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[color:var(--text-body)]">
          {description}
        </p>
      </motion.header>

      <WorkspaceQuickActions preset="hub" />

      <motion.section
        initial={false}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.05, duration: 0.35 }}
        aria-labelledby="recent-projects-heading"
        className="mb-14"
      >
        <SectionHeading
          id="recent-projects-heading"
          action={
            projectCount > RECENT_PROJECT_LIMIT ? (
              <button
                type="button"
                onClick={() => router.push(routes.platform.projects)}
                className="flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground"
              >
                All projects
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            ) : null
          }
        >
          Recent
        </SectionHeading>

        {recentProjects.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border/80 bg-card/50 px-6 py-20 text-center shadow-[var(--nx-card-shadow)]">
            <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-muted ring-1 ring-border/60">
              <FolderOpen className="h-7 w-7 text-muted-foreground" />
            </div>
            <p className="font-heading text-lg font-semibold text-foreground">
              No projects yet
            </p>
            <p className="mt-2 max-w-sm text-sm text-muted-foreground">
              Create your first project to open the editor, invite your team,
              and ship from one workspace.
            </p>
            <div className="mt-8">
              <PrimaryAction icon={Plus} href={routes.platform.create}>
                Create project
              </PrimaryAction>
            </div>
          </div>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-border/60 bg-card shadow-[var(--nx-card-shadow)]">
            <div className="border-b border-border/50 bg-muted/25 px-4 py-3 sm:px-5">
              <p className="text-xs font-medium text-muted-foreground">
                Last edited — open the editor with one click
              </p>
            </div>
            <div className="divide-y divide-border/40 p-2 sm:p-3">
              {recentProjects.map((project, i) => (
                <ProjectRow key={project._id} project={project} index={i} />
              ))}
            </div>
          </div>
        )}
      </motion.section>

      {projectCount === 0 ? (
        <motion.section
          initial={false}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.1, duration: 0.35 }}
        >
          <SectionHeading>What you can do</SectionHeading>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {PLATFORM_FEATURES.map((feature, i) => {
              const Icon = feature.icon
              return (
                <motion.div
                  key={feature.title}
                  initial={false}
                  animate={{ opacity: 1 }}
                  transition={{ delay: 0.06 + i * 0.03 }}
                  className="flex items-start gap-4 rounded-2xl border border-border/60 bg-card p-5 shadow-[var(--nx-card-shadow)] transition-shadow duration-200 hover:shadow-[var(--nx-card-shadow-hover)]"
                >
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-foreground/8 to-foreground/4 ring-1 ring-border/50">
                    <Icon className="h-[18px] w-[18px] text-foreground/70" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-foreground">
                      {feature.title}
                    </p>
                    <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                      {feature.description}
                    </p>
                  </div>
                </motion.div>
              )
            })}
          </div>
        </motion.section>
      ) : null}
    </PageShell>
  )
}
