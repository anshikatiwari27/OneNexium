"use client"

import Image from "next/image"
import Link from "next/link"
import { Menu, PanelLeftClose } from "lucide-react"
import { useEffect, useState } from "react"

import { routes } from "@/config/routes"
import { signOutOnCurrentOrigin } from "@/shared/lib/auth/sign-out-client"
import { siteConfig } from "@/config/site"
import { AdminBreadcrumbs } from "@/features/admin/shell/components/admin-breadcrumbs"
import { AppThemeSegment } from "@/shared/components/theme"
import { Button } from "@/shared/components/ui/button"
import { APP_NAME, LOGO_URL } from "@/shared/lib/brand"
import { cn } from "@/shared/lib/utils"

function initialsFromName(name: string) {
  return name
    .split(/\s+/)
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2) || "?"
}

type AdminTopbarProps = {
  onMenuClick: () => void
  /** Mobile drawer open */
  mobileNavOpen: boolean
  /** Large viewports: sidebar rail hidden */
  desktopSidebarCollapsed: boolean
  userEmail: string | null
  userName: string | null
  userImage: string | null
}

/**
 * Sticky top bar: sidebar control (viewport left) → logo → context; user actions on the right.
 * The inner row is **full-bleed** (no `mx-auto` / no max-width): centering the bar to
 * `--admin-content-max` left a dead zone next to the sidebar; the shell’s main column already
 * caps page content below.
 */
export function AdminTopbar({
  onMenuClick,
  mobileNavOpen,
  desktopSidebarCollapsed,
  userEmail,
  userName,
  userImage,
}: AdminTopbarProps) {
  const label = userName?.trim() || userEmail || "Admin"

  const [isLg, setIsLg] = useState<boolean | null>(null)
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)")
    const sync = () => setIsLg(mq.matches)
    sync()
    mq.addEventListener("change", sync)
    return () => mq.removeEventListener("change", sync)
  }, [])

  /** null isLg matches server; treat as mobile for icon until measured. */
  const navExpanded = isLg ? !desktopSidebarCollapsed : mobileNavOpen

  return (
    <header
      className={cn(
        "shrink-0 sticky top-0 z-30 flex w-full min-w-0 items-center border-b border-border/80",
        "bg-[var(--nx-topbar-bg)] shadow-sm backdrop-blur-md supports-[backdrop-filter]:bg-[var(--nx-topbar-bg)]/90",
      )}
    >
      <div
        className={cn(
          "flex h-14 w-full min-w-0 items-center justify-between gap-3",
          /* Full width: align to viewport edges; main content below uses section-container */
          "pl-2 pr-[var(--container-px)] sm:pl-3",
        )}
      >
        <div className="flex min-h-0 min-w-0 flex-1 items-center gap-2 sm:gap-3">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="shrink-0"
            aria-label={navExpanded ? "Close navigation" : "Open navigation"}
            aria-expanded={navExpanded}
            aria-controls="admin-sidebar"
            onClick={onMenuClick}
          >
            {navExpanded ? (
              <PanelLeftClose className="h-5 w-5" />
            ) : (
              <Menu className="h-5 w-5" />
            )}
          </Button>

          <Link
            href={routes.marketing.home}
            className="flex min-w-0 shrink-0 items-center"
            title={`${APP_NAME} — marketing home`}
          >
            <Image
              src={LOGO_URL}
              alt={APP_NAME}
              width={160}
              height={40}
              className="h-7 w-auto max-w-[120px] object-contain object-left sm:max-w-[128px]"
              priority
              unoptimized
            />
          </Link>

          <div className="hidden h-6 w-px shrink-0 bg-border sm:block" aria-hidden />

          <div className="hidden min-w-0 sm:block">
            <p className="text-[0.65rem] font-semibold uppercase tracking-[0.22em] text-primary">
              Super admin
            </p>
            <AdminBreadcrumbs className="mt-1 max-w-[min(100%,28rem)] lg:max-w-xl" />
            <p className="mt-1 truncate text-[11px] text-muted-foreground/90" title={siteConfig.name}>
              {siteConfig.name}
            </p>
          </div>
        </div>

        <div className="flex min-w-0 items-center justify-end gap-1.5 sm:gap-2">
          <div className="hidden min-w-0 max-w-[200px] items-center gap-2 sm:flex md:max-w-xs">
            {userImage ? (
              <img
                src={userImage}
                alt=""
                className="h-8 w-8 shrink-0 rounded-full object-cover ring-1 ring-border"
                referrerPolicy="no-referrer"
              />
            ) : (
              <span
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/20 text-xs font-bold text-primary"
                aria-hidden
              >
                {initialsFromName(label)}
              </span>
            )}
            <div className="min-w-0 text-right">
              <p className="truncate text-xs text-muted-foreground" title={userEmail ?? undefined}>
                {userEmail || "—"}
              </p>
            </div>
          </div>

          <div className="h-5 w-px shrink-0 bg-border/80" aria-hidden />
          <AppThemeSegment compact />
          <Button variant="ghost" size="sm" className="hidden px-2 sm:inline-flex" asChild>
            <Link href={routes.platform.dashboard}>App</Link>
          </Button>
          <Button variant="ghost" size="sm" className="hidden px-2 md:inline-flex" asChild>
            <Link href={routes.marketing.home}>Site</Link>
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="shrink-0 text-xs"
            onClick={() => void signOutOnCurrentOrigin(routes.marketing.home)}
          >
            Sign out
          </Button>
        </div>
      </div>
    </header>
  )
}
