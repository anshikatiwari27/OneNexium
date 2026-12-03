"use client"

import Link from "next/link"
import { ChevronRight } from "lucide-react"
import { usePathname } from "next/navigation"

import { routes } from "@/config/routes"
import { cn } from "@/shared/lib/utils"

const UUID_SEGMENT =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export type AdminBreadcrumbsProps = {
  className?: string
}

type Crumb = { label: string; href?: string }

function crumbsForPath(pathname: string | null): Crumb[] {
  if (!pathname) return [{ label: "Overview" }]
  const path = pathname.replace(/\/$/, "") || "/"
  if (!path.startsWith("/admin")) return []

  const segments = path.split("/").filter(Boolean)
  if (segments.length <= 1) {
    return [{ label: "Overview" }]
  }

  const out: Crumb[] = [{ label: "Overview", href: routes.admin.overview }]

  if (segments[1] === "marketing" && segments[2] === "blog") {
    const fourth = segments[3]
    out.push({ label: "Marketing" })
    if (fourth === "new") {
      out.push({ label: "Blog", href: routes.admin.marketingBlog })
      out.push({ label: "New" })
    } else if (fourth && UUID_SEGMENT.test(fourth)) {
      out.push({ label: "Blog", href: routes.admin.marketingBlog })
      out.push({ label: "Post" })
    } else {
      out.push({ label: "Blog" })
    }
    return out
  }

  const [, section, maybeId] = segments

  if (section === "users") {
    if (maybeId && UUID_SEGMENT.test(maybeId)) {
      out.push({ label: "Users", href: routes.admin.users })
      out.push({ label: "User" })
    } else {
      out.push({ label: "Users" })
    }
  } else if (section === "projects") {
    if (maybeId && UUID_SEGMENT.test(maybeId)) {
      out.push({ label: "Projects", href: routes.admin.projects })
      out.push({ label: "Project" })
    } else {
      out.push({ label: "Projects" })
    }
  } else if (section === "build-jobs") {
    out.push({ label: "Build jobs" })
  } else if (section === "templates") {
    if (maybeId === "new") {
      out.push({ label: "Templates", href: routes.admin.templates })
      out.push({ label: "New" })
    } else if (maybeId && UUID_SEGMENT.test(maybeId)) {
      out.push({ label: "Templates", href: routes.admin.templates })
      out.push({ label: "Template" })
    } else {
      out.push({ label: "Templates" })
    }
  } else if (section === "system") {
    out.push({ label: "System" })
  } else if (section === "analytics") {
    out.push({ label: "Analytics" })
  } else if (section === "reports") {
    out.push({ label: "Reports" })
  }

  return out
}

/**
 * Path-aware trail for super-admin wayfinding (client: needs `usePathname`).
 */
export function AdminBreadcrumbs({ className }: AdminBreadcrumbsProps) {
  const pathname = usePathname()
  const crumbs = crumbsForPath(pathname)

  return (
    <nav
      aria-label="Breadcrumb"
      className={cn("flex min-w-0 items-center gap-1 text-sm text-muted-foreground", className)}
    >
      {crumbs.map((c, i) => {
        const last = i === crumbs.length - 1
        const showSep = i > 0
        return (
          <span key={`${c.label}-${i}`} className="flex min-w-0 items-center gap-1">
            {showSep ? (
              <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-60" aria-hidden />
            ) : null}
            {c.href != null && !last ? (
              <Link
                href={c.href}
                className="truncate font-medium text-primary underline-offset-2 transition-colors hover:text-foreground hover:underline"
              >
                {c.label}
              </Link>
            ) : (
              <span
                className={cn(
                  "truncate font-medium",
                  last ? "text-foreground" : "text-muted-foreground",
                )}
              >
                {c.label}
              </span>
            )}
          </span>
        )
      })}
    </nav>
  )
}
