import { routes } from "@/config/routes"

import type { LucideIcon } from "lucide-react"
import {
  BarChart3,
  Boxes,
  Briefcase,
  Cpu,
  FileBarChart,
  Hammer,
  Inbox,
  LayoutTemplate,
  LineChart,
  Newspaper,
  Settings,
  Users,
} from "lucide-react"

/** Sidebar section ids — used for labels and stable ordering. */
export type AdminNavSectionId = "platform" | "insights" | "marketing" | "content"

export const adminNavSectionLabels: Record<AdminNavSectionId, string> = {
  platform: "Platform",
  insights: "Insights",
  marketing: "Marketing",
  content: "Content & access",
}

export const adminNavSectionOrder: AdminNavSectionId[] = [
  "platform",
  "insights",
  "marketing",
  "content",
]

export type AdminNavItem = {
  href: string
  label: string
  /** Compact label (mobile or collapsed patterns). */
  shortLabel: string
  icon: LucideIcon
  section: AdminNavSectionId
  /** Optional one-line context under the label in the sidebar. */
  description?: string
}

/**
 * Super admin primary navigation. Keep in sync with `routes.admin` and
 * `app/(admin)/admin` routes.
 */
export const adminNavItems: AdminNavItem[] = [
  {
    href: routes.admin.overview,
    label: "Overview",
    shortLabel: "Home",
    icon: BarChart3,
    section: "platform",
    description: "KPIs & health",
  },
  {
    href: routes.admin.users,
    label: "Users",
    shortLabel: "Users",
    icon: Users,
    section: "platform",
  },
  {
    href: routes.admin.projects,
    label: "Projects",
    shortLabel: "Projects",
    icon: Boxes,
    section: "platform",
  },
  {
    href: routes.admin.buildJobs,
    label: "Build jobs",
    shortLabel: "Builds",
    icon: Hammer,
    section: "platform",
  },
  {
    href: routes.admin.settings,
    label: "Settings",
    shortLabel: "Settings",
    icon: Settings,
    section: "platform",
    description: "Form templates & config",
  },
  {
    href: routes.admin.system,
    label: "System",
    shortLabel: "Sys",
    icon: Cpu,
    section: "platform",
    description: "Runtime & connectivity",
  },
  {
    href: routes.admin.analytics,
    label: "Analytics",
    shortLabel: "Analytics",
    icon: LineChart,
    section: "insights",
    description: "Trends & comparisons",
  },
  {
    href: routes.admin.reports,
    label: "Reports",
    shortLabel: "Reports",
    icon: FileBarChart,
    section: "insights",
    description: "CSV exports",
  },
  {
    href: routes.admin.marketingBlog,
    label: "Blog",
    shortLabel: "Blog",
    icon: Newspaper,
    section: "marketing",
    description: "Editorial posts — /blog",
  },
  {
    href: routes.admin.careers,
    label: "Careers",
    shortLabel: "Careers",
    icon: Briefcase,
    section: "marketing",
    description: "Job postings — /careers",
  },
  {
    href: routes.admin.submissions,
    label: "Submissions",
    shortLabel: "Subs",
    icon: Inbox,
    section: "marketing",
    description: "Application inbox",
  },
  {
    href: routes.admin.templates,
    label: "Templates",
    shortLabel: "Tmpl",
    icon: LayoutTemplate,
    section: "content",
  },
]

export function getAdminNavItemsBySection(
  id: AdminNavSectionId,
): AdminNavItem[] {
  return adminNavItems.filter((i) => i.section === id)
}
