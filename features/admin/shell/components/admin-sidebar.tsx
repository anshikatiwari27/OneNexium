"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"

import {
  adminNavSectionLabels,
  adminNavSectionOrder,
  getAdminNavItemsBySection,
  type AdminNavSectionId,
} from "@/config/admin-nav"
import { cn } from "@/shared/lib/utils"

type AdminSidebarProps = {
  id?: string
  mobileOpen: boolean
  desktopCollapsed?: boolean
  onNavigate?: () => void
}

function isActivePath(pathname: string, href: string) {
  if (href === "/admin") {
    return pathname === "/admin" || pathname === "/admin/"
  }
  return pathname === href || pathname.startsWith(`${href}/`)
}

export function AdminSidebar({
  id,
  mobileOpen,
  desktopCollapsed = false,
  onNavigate,
}: AdminSidebarProps) {
  const pathname = usePathname()

  return (
    <aside
      id={id}
      className={cn(
        "shrink-0 fixed inset-y-0 left-0 z-50 flex min-h-0 min-w-0 w-[min(15rem,84vw)] flex-col border-r border-border/80 bg-[var(--nx-sidebar-bg)] transition-[width,transform,min-width,opacity] duration-200 ease-out lg:static lg:z-0 lg:h-full lg:w-56 lg:min-h-0 lg:min-w-[14rem] lg:max-w-[14rem] lg:translate-x-0 lg:self-stretch lg:shadow-[var(--nx-sidebar-shadow)]",
        mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0",
        desktopCollapsed &&
          "lg:w-0 lg:min-w-0 lg:max-w-0 lg:overflow-hidden lg:border-transparent lg:opacity-0 lg:shadow-none lg:pointer-events-none",
      )}
      aria-label="Super admin navigation"
      aria-hidden={desktopCollapsed ? true : undefined}
    >
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-2 py-3 lg:py-4">
        <p className="px-2.5 pb-2 text-[0.6rem] font-semibold uppercase tracking-[0.2em] text-muted-foreground lg:hidden">
          Navigation
        </p>
        {adminNavSectionOrder.map((sectionId: AdminNavSectionId) => {
          const items = getAdminNavItemsBySection(sectionId)
          if (items.length === 0) return null
          return (
            <div key={sectionId} className="mb-3 last:mb-0">
              <p className="mb-1 px-2.5 text-[0.6rem] font-semibold uppercase tracking-[0.18em] text-muted-foreground/70">
                {adminNavSectionLabels[sectionId]}
              </p>
              <ul className="flex flex-col gap-px">
                {items.map((item) => {
                  const active = pathname ? isActivePath(pathname, item.href) : false
                  const Icon = item.icon
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        onClick={() => onNavigate?.()}
                        title={item.description}
                        className={cn(
                          "group flex items-center gap-2.5 rounded-md px-2.5 py-[7px] text-[13px] font-medium transition-colors",
                          active
                            ? "bg-[var(--nx-nav-active-bg)] text-foreground ring-1 ring-[var(--nx-nav-active-border)]"
                            : "text-muted-foreground hover:bg-muted/50 hover:text-foreground",
                        )}
                      >
                        <Icon
                          className={cn(
                            "h-[15px] w-[15px] shrink-0",
                            active
                              ? "text-primary"
                              : "text-muted-foreground/70 group-hover:text-foreground/80",
                          )}
                          strokeWidth={1.75}
                          aria-hidden
                        />
                        <span className="truncate">{item.label}</span>
                      </Link>
                    </li>
                  )
                })}
              </ul>
            </div>
          )
        })}
      </div>
    </aside>
  )
}
