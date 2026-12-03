"use client"

import { usePathname } from "next/navigation"
import { useCallback, useEffect, useState } from "react"

import { AdminSidebar } from "@/features/admin/shell/components/admin-sidebar"
import { AdminTopbar } from "@/features/admin/shell/components/admin-topbar"
import { cn } from "@/shared/lib/utils"

type AdminShellProps = {
  children: React.ReactNode
  userEmail: string | null
  userName: string | null
  userImage: string | null
}

/**
 * Root layout for the super-admin area: top bar + sidebar + main.
 *
 * **Scroll model:** The shell is locked to the viewport (`h-[100dvh]` + `overflow-hidden`) so
 * only `#admin-main` scrolls. A `min-h-[100dvh]` root would let the flex column grow with page
 * content, the main column would expand instead of scrolling internally, and a `lg:static`
 * sidebar would leave the viewport with the document — that is why height is capped here.
 */
export function AdminShell({
  children,
  userEmail,
  userName,
  userImage,
}: AdminShellProps) {
  const pathname = usePathname()
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [desktopSidebarCollapsed, setDesktopSidebarCollapsed] = useState(false)

  const closeMobileNav = useCallback(() => setMobileNavOpen(false), [])

  useEffect(() => {
    closeMobileNav()
  }, [pathname, closeMobileNav])

  const handleMenuClick = useCallback(() => {
    if (window.matchMedia("(min-width: 1024px)").matches) {
      setDesktopSidebarCollapsed((c) => !c)
    } else {
      setMobileNavOpen((o) => !o)
    }
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeMobileNav()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [closeMobileNav])

  return (
    <div
      data-admin-panel
      className="admin-panel-root flex h-[100dvh] max-h-[100dvh] min-h-0 flex-col overflow-hidden bg-background"
    >
      <AdminTopbar
        onMenuClick={handleMenuClick}
        mobileNavOpen={mobileNavOpen}
        desktopSidebarCollapsed={desktopSidebarCollapsed}
        userEmail={userEmail}
        userName={userName}
        userImage={userImage}
      />

      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        <button
          type="button"
          aria-label="Close navigation"
          aria-hidden={!mobileNavOpen}
          className={cn(
            "no-print fixed inset-0 z-40 bg-black/50 transition-opacity lg:hidden",
            mobileNavOpen
              ? "opacity-100"
              : "pointer-events-none opacity-0",
          )}
          onClick={closeMobileNav}
        />
        <AdminSidebar
          id="admin-sidebar"
          mobileOpen={mobileNavOpen}
          desktopCollapsed={desktopSidebarCollapsed}
          onNavigate={closeMobileNav}
        />

        <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
          <div
            className="pointer-events-none absolute inset-0 bg-[var(--nx-workspace-canvas)]"
            aria-hidden
          />
          <div
            className="pointer-events-none absolute inset-0 bg-[image:var(--nx-workspace-veil)]"
            aria-hidden
          />
          <main
            id="admin-main"
            className="admin-main-scroller relative z-10 flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-y-contain"
            tabIndex={-1}
          >
            <div className="section-container max-w-[min(100%,var(--container-max))] flex-1 py-6 sm:py-8 lg:py-10">
              {children}
            </div>
          </main>
        </div>
      </div>
    </div>
  )
}
