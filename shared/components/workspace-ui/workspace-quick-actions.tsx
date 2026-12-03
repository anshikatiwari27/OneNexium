"use client"

import { useRouter } from "next/navigation"
import { motion } from "motion/react"
import type { LucideIcon } from "lucide-react"
import {
  FolderOpen,
  LayoutDashboard,
  LayoutGrid,
  Plus,
  Settings,
} from "lucide-react"

import { routes } from "@/config/routes"
import { cn } from "@/shared/lib/utils"

import { SectionHeading } from "./section-heading"

export type WorkspaceQuickActionsPreset = "hub" | "projects"

type QuickActionDef = {
  label: string
  description: string
  href: string
  icon: LucideIcon
  accent?: boolean
}

/**
 * Canonical shortcuts for workspace surfaces. `hub` is the merged
 * dashboard; `projects` swaps "All projects" for "Dashboard" so the
 * grid stays useful on the projects index without redundant navigation.
 */
const QUICK_ACTIONS_BY_PRESET: Record<
  WorkspaceQuickActionsPreset,
  readonly QuickActionDef[]
> = {
  hub: [
    {
      label: "New project",
      description: "Start building with AI",
      href: routes.platform.create,
      icon: Plus,
      accent: true,
    },
    {
      label: "All projects",
      description: "Browse and manage everything",
      href: routes.platform.projects,
      icon: FolderOpen,
    },
    {
      label: "Templates",
      description: "Ready-made starting points",
      href: routes.platform.templates,
      icon: LayoutGrid,
    },
    {
      label: "Settings",
      description: "Account & preferences",
      href: routes.platform.settings,
      icon: Settings,
    },
  ],
  projects: [
    {
      label: "New project",
      description: "Start building with AI",
      href: routes.platform.create,
      icon: Plus,
      accent: true,
    },
    {
      label: "Dashboard",
      description: "Workspace overview & recent",
      href: routes.platform.dashboard,
      icon: LayoutDashboard,
    },
    {
      label: "Templates",
      description: "Ready-made starting points",
      href: routes.platform.templates,
      icon: LayoutGrid,
    },
    {
      label: "Settings",
      description: "Account & preferences",
      href: routes.platform.settings,
      icon: Settings,
    },
  ],
}

export type WorkspaceQuickActionsProps = {
  preset: WorkspaceQuickActionsPreset
  className?: string
}

/**
 * Primary shortcut row — always placed directly under `PageHeader` on
 * hub and projects pages so navigation is visible without scrolling.
 */
export function WorkspaceQuickActions({
  preset,
  className,
}: WorkspaceQuickActionsProps) {
  const router = useRouter()
  const items = QUICK_ACTIONS_BY_PRESET[preset]

  return (
    <motion.section
      initial={false}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: "easeOut" }}
      aria-label="Quick actions"
      className={cn("mb-10 sm:mb-12", className)}
    >
      <SectionHeading>Quick actions</SectionHeading>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {items.map((action, i) => {
          const Icon = action.icon
          return (
            <motion.button
              key={action.label}
              type="button"
              initial={false}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.03 + i * 0.02 }}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => router.push(action.href)}
              className={cn(
                "group flex cursor-pointer flex-col items-start gap-3 rounded-2xl border p-5 text-left transition-all duration-200",
                action.accent
                  ? "border-foreground/15 bg-foreground text-background shadow-md hover:shadow-[var(--nx-shadow-primary-hover)]"
                  : "border-border/60 bg-card shadow-[var(--nx-card-shadow)] hover:border-border hover:shadow-[var(--nx-card-shadow-hover)]",
              )}
            >
              <div
                className={cn(
                  "flex h-10 w-10 items-center justify-center rounded-xl",
                  action.accent
                    ? "bg-background/15 ring-1 ring-background/20"
                    : "bg-gradient-to-br from-foreground/8 to-foreground/4 ring-1 ring-border/50",
                )}
              >
                <Icon
                  className={cn(
                    "h-[18px] w-[18px]",
                    action.accent ? "text-background" : "text-foreground/70",
                  )}
                />
              </div>
              <div>
                <p
                  className={cn(
                    "text-sm font-semibold",
                    action.accent ? "text-background" : "text-foreground",
                  )}
                >
                  {action.label}
                </p>
                <p
                  className={cn(
                    "mt-0.5 text-xs leading-relaxed",
                    action.accent
                      ? "text-background/60"
                      : "text-muted-foreground",
                  )}
                >
                  {action.description}
                </p>
              </div>
            </motion.button>
          )
        })}
      </div>
    </motion.section>
  )
}
