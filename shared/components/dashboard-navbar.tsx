"use client"

import Image from "next/image"
import Link from "next/link"
import { useSession } from "next-auth/react"
import { usePathname, useRouter } from "next/navigation"
import { Search, Bell, PanelLeft, Coins, X, Loader2 } from "lucide-react"
import { routes } from "@/config/routes"
import { APP_NAME, LOGO_URL } from "@/shared/lib/brand"
import { ProfileDropdown } from "@/shared/components/profile-dropdown"
import { useState, useEffect, useRef, useCallback, useDeferredValue } from "react"
import {
  useCreditBalance,
  useCreditPacks,
  useStartCheckout,
  formatCredits,
  formatUsdFromCents,
} from "@/features/billing/hooks"
import { BillingFetchError } from "@/features/billing/queries"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/shared/components/ui/dialog"
import { Button } from "@/shared/components/ui/button"
import { toast } from "sonner"
import {
  useNavbarProjectsInfinite,
  useMyInvites,
  useAcceptInvite,
  useDeclineInvite,
} from "@/features/workspace/store"
import { AppThemeSegment } from "@/shared/components/theme"

function getPageTitle(pathname: string): string {
  const segments = pathname.split("/").filter(Boolean)
  const last = segments[segments.length - 1] ?? ""

  const titles: Record<string, string> = {
    dashboard: "Dashboard",
    projects: "Projects",
    create: "New Project",
    templates: "Templates",
    settings: "Settings",
    billing: "Billing",
  }

  return titles[last] ?? APP_NAME
}

type DashboardNavbarProps = {
  collapsed: boolean
  onToggleSidebar: () => void
}

export default function DashboardNavbar({
  collapsed,
  onToggleSidebar,
}: DashboardNavbarProps) {
  useSession()
  const pathname = usePathname()
  const router = useRouter()
  const pageTitle = getPageTitle(pathname)

  const [creditsOpen, setCreditsOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState("")
  const [notifOpen, setNotifOpen] = useState(false)
  const notifRef = useRef<HTMLDivElement>(null)

  const deferredSearch = useDeferredValue(searchQuery.trim())
  const {
    projects: projectsFromApi,
    fetchNextPage: fetchMoreNavbarProjects,
    hasNextPage: navbarProjectsHasMore,
    isFetchingNextPage: navbarProjectsLoadingMore,
    isPending: navbarProjectsPending,
  } = useNavbarProjectsInfinite(deferredSearch)
  const displayedProjects = projectsFromApi ?? []
  const invites = useMyInvites()
  const acceptInvite = useAcceptInvite()
  const declineInvite = useDeclineInvite()

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault()
        setSearchOpen(true)
      }
    }
    document.addEventListener("keydown", onKeyDown)
    return () => document.removeEventListener("keydown", onKeyDown)
  }, [])

  useEffect(() => {
    if (!notifOpen) return
    function onClick(e: MouseEvent) {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false)
      }
    }
    document.addEventListener("mousedown", onClick)
    return () => document.removeEventListener("mousedown", onClick)
  }, [notifOpen])

  const handleAccept = useCallback(async (id: string) => {
    try {
      const projectId = await acceptInvite(id)
      toast.success("Invite accepted!")
      if (projectId) router.push(`/project/${projectId}`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to accept invite")
    }
  }, [acceptInvite, router])

  const handleDecline = useCallback(async (id: string) => {
    try {
      await declineInvite(id)
      toast.success("Invite declined")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to decline invite")
    }
  }, [declineInvite])

  /*
   * Credit Management Engine — live wallet & catalog. Both hooks return
   * `undefined` while loading; we degrade the UI to the "—" placeholder so
   * the layout doesn't shift when the data arrives.
   */
  const balance = useCreditBalance()
  const packsCatalog = useCreditPacks()
  const checkoutMutation = useStartCheckout()
  const [pendingPackId, setPendingPackId] = useState<string | null>(null)

  const handleStartCheckout = useCallback(
    async (packId: string) => {
      if (pendingPackId) return
      setPendingPackId(packId)
      try {
        const { url } = await checkoutMutation.mutateAsync(packId)
        // `window.location.href = url` keeps the redirect inside the
        // user-gesture stack (avoids Safari pop-up blocking).
        window.location.href = url
      } catch (err) {
        const isFetchErr = err instanceof BillingFetchError
        const fallback = "Couldn't start checkout. Please try again."
        toast.error(isFetchErr ? err.message || fallback : fallback)
        setPendingPackId(null)
      }
    },
    [checkoutMutation, pendingPackId],
  )

  const inviteCount = invites?.length ?? 0
  const balanceLabel =
    balance === undefined ? "—" : formatCredits(balance.available)

  return (
    <header className="sticky top-0 z-40 flex h-14 w-full shrink-0 items-center justify-between border-b border-border/60 bg-[var(--nx-topbar-bg)] px-4 backdrop-blur-xl backdrop-saturate-150">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onToggleSidebar}
          className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-transparent text-muted-foreground transition-colors hover:border-border/80 hover:bg-card/80 hover:text-foreground"
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          <PanelLeft className="h-[18px] w-[18px]" />
        </button>

        <div className="hidden h-6 w-px shrink-0 bg-border/70 sm:block" />

        <Link
          href={routes.platform.dashboard}
          className="hidden shrink-0 items-center md:flex"
          title={`${APP_NAME} — Dashboard`}
        >
          <Image
            src={LOGO_URL}
            alt={APP_NAME}
            width={160}
            height={40}
            className="h-6 w-auto max-w-[min(140px,36vw)] object-contain object-left"
            priority
            unoptimized
          />
        </Link>

        <div className="hidden h-6 w-px shrink-0 bg-border/70 md:block" />

        <div className="min-w-0">
          <p className="truncate text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground/90">
            Platform
          </p>
          <h1 className="font-heading truncate text-base font-semibold tracking-tight text-foreground sm:text-lg">
            {pageTitle}
          </h1>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
        <AppThemeSegment compact />

        {/* Search */}
        <button
          type="button"
          onClick={() => setSearchOpen(true)}
          className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-transparent text-muted-foreground transition-colors hover:border-border/80 hover:bg-card/80 hover:text-foreground"
          aria-label="Search projects"
          title="Search (⌘K)"
        >
          <Search className="h-4 w-4" />
        </button>

        {/* Notifications */}
        <div className="relative" ref={notifRef}>
          <button
            type="button"
            onClick={() => setNotifOpen((v) => !v)}
            className="relative flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-transparent text-muted-foreground transition-colors hover:border-border/80 hover:bg-card/80 hover:text-foreground"
            aria-label="Notifications"
          >
            <Bell className="h-4 w-4" />
            {inviteCount > 0 && (
              <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--nx-violet)] px-1 text-[10px] font-bold text-white ring-2 ring-[var(--nx-topbar-bg)]">
                {inviteCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 top-full z-50 mt-2 w-80 overflow-hidden rounded-2xl border border-border/80 bg-card shadow-xl">
              <div className="flex items-center justify-between border-b border-border/60 px-4 py-3">
                <h3 className="text-sm font-semibold text-foreground">Notifications</h3>
                <button
                  type="button"
                  onClick={() => setNotifOpen(false)}
                  className="cursor-pointer text-muted-foreground hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="max-h-72 overflow-y-auto">
                {!invites ? (
                  <p className="px-4 py-6 text-center text-sm text-muted-foreground">Loading…</p>
                ) : invites.length === 0 ? (
                  <p className="px-4 py-6 text-center text-sm text-muted-foreground">No notifications</p>
                ) : (
                  invites.map((inv) => (
                    <div
                      key={inv._id}
                      className="border-b border-border/40 px-4 py-3 last:border-0"
                    >
                      <p className="text-sm text-foreground">
                        <span className="font-semibold">{inv.inviterName}</span> invited you to{" "}
                        <span className="font-semibold">{inv.projectName}</span> as{" "}
                        <span className="capitalize">{inv.role}</span>
                      </p>
                      <div className="mt-2 flex gap-2">
                        <button
                          type="button"
                          onClick={() => handleAccept(inv._id)}
                          className="cursor-pointer rounded-lg bg-foreground px-3 py-1 text-xs font-semibold text-background transition-opacity hover:opacity-90"
                        >
                          Accept
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDecline(inv._id)}
                          className="cursor-pointer rounded-lg border border-border px-3 py-1 text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground"
                        >
                          Decline
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* Credits — live balance pill, opens purchase dialog */}
        <button
          type="button"
          onClick={() => setCreditsOpen(true)}
          className="flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--nx-nav-active-border)] bg-[var(--nx-nav-pill-bg)] px-3 text-sm font-semibold text-foreground shadow-sm transition-all hover:border-[var(--nx-nav-active-border)] hover:bg-[var(--nx-nav-active-bg)]"
          title={
            balance
              ? `Available ${formatCredits(balance.available)} · Reserved ${formatCredits(balance.reservedCredits)}`
              : "Open credits"
          }
          aria-label={`Credits: ${balanceLabel} available`}
        >
          <Coins className="h-3.5 w-3.5 text-[var(--nx-violet)]" />
          <span className="tabular-nums">{balanceLabel}</span>
        </button>

        <Dialog open={creditsOpen} onOpenChange={setCreditsOpen}>
          <DialogContent className="gap-0 overflow-hidden border-border/80 p-0 sm:max-w-md">
            <DialogHeader className="border-b border-border/60 bg-muted/30 px-6 py-5 text-left">
              <DialogTitle className="font-heading text-xl">
                Add Credits
              </DialogTitle>
              <DialogDescription className="text-sm text-muted-foreground">
                Credits power AI generation, deployments, and premium features.
              </DialogDescription>
            </DialogHeader>

            <div className="border-b border-border/60 bg-card/50 px-6 py-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">
                    Available
                  </p>
                  <p className="mt-1 font-heading text-2xl font-semibold tabular-nums text-foreground">
                    {balanceLabel}
                  </p>
                </div>
                {balance && balance.reservedCredits > 0 ? (
                  <div className="text-right">
                    <p className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
                      In flight
                    </p>
                    <p className="mt-1 text-sm font-semibold tabular-nums text-foreground">
                      {formatCredits(balance.reservedCredits)}
                    </p>
                  </div>
                ) : null}
              </div>
            </div>

            {!packsCatalog || packsCatalog.packs.length === 0 ? (
              <div className="px-6 py-10 text-center text-sm text-muted-foreground">
                {packsCatalog === undefined
                  ? "Loading packs…"
                  : "No credit packs are available right now."}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3 p-6">
                {packsCatalog.packs.map((pack) => {
                  const isPending = pendingPackId === pack.id
                  return (
                    <button
                      key={pack.id}
                      type="button"
                      disabled={Boolean(pendingPackId)}
                      onClick={() => {
                        void handleStartCheckout(pack.id)
                      }}
                      className="group relative flex cursor-pointer flex-col items-center gap-1 rounded-2xl border border-border/80 bg-card p-4 shadow-[var(--nx-card-shadow)] transition-all hover:border-[var(--nx-nav-active-border)] hover:shadow-[var(--nx-card-shadow-hover)] disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {pack.popular ? (
                        <span className="absolute -top-2 right-3 rounded-full bg-[var(--nx-violet)] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white shadow">
                          Popular
                        </span>
                      ) : null}
                      <span className="text-2xl font-bold tracking-tight text-foreground tabular-nums">
                        {formatCredits(pack.credits)}
                      </span>
                      <span className="text-xs text-muted-foreground">credits</span>
                      <span className="mt-1 text-sm font-semibold text-foreground">
                        {formatUsdFromCents(pack.priceUsdCents)}
                      </span>
                      {pack.label ? (
                        <span className="mt-0.5 text-[10px] uppercase tracking-[0.16em] text-muted-foreground">
                          {pack.label}
                        </span>
                      ) : null}
                      {isPending ? (
                        <span className="absolute inset-0 flex items-center justify-center rounded-2xl bg-card/80 backdrop-blur-sm">
                          <Loader2 className="h-4 w-4 animate-spin text-[var(--nx-violet)]" />
                        </span>
                      ) : null}
                    </button>
                  )
                })}
              </div>
            )}

            <div className="flex items-center justify-between gap-3 border-t border-border/60 bg-muted/20 px-6 py-4">
              <Link
                href={routes.platform.billing}
                onClick={() => setCreditsOpen(false)}
                className="text-xs font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
              >
                View transactions →
              </Link>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setCreditsOpen(false)}
                className="cursor-pointer rounded-xl"
              >
                Close
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        {/* Search Dialog */}
        <Dialog open={searchOpen} onOpenChange={setSearchOpen}>
          <DialogContent className="gap-0 overflow-hidden border-border/80 p-0 sm:max-w-lg">
            <DialogHeader className="sr-only">
              <DialogTitle>Search Projects</DialogTitle>
              <DialogDescription>Find a project by name or description</DialogDescription>
            </DialogHeader>
            <div className="flex items-center gap-3 border-b border-border/60 px-4 py-3">
              <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
              <input
                autoFocus
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search projects…"
                className="flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
              />
              <kbd className="hidden rounded-md border border-border bg-muted/50 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground sm:inline">
                ESC
              </kbd>
            </div>
            <div className="max-h-72 overflow-y-auto">
              {navbarProjectsPending && projectsFromApi === undefined ? (
                <p className="px-4 py-8 text-center text-sm text-muted-foreground">
                  Loading projects…
                </p>
              ) : displayedProjects.length === 0 ? (
                <p className="px-4 py-8 text-center text-sm text-muted-foreground">
                  {searchQuery ? "No projects found" : "No projects yet"}
                </p>
              ) : (
                displayedProjects.map((p) => (
                  <button
                    key={p._id}
                    type="button"
                    onClick={() => {
                      setSearchOpen(false)
                      setSearchQuery("")
                      router.push(`/project/${p._id}`)
                    }}
                    className="flex w-full cursor-pointer items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/50"
                  >
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-muted text-xs font-bold text-muted-foreground">
                      {p.name.charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-foreground">
                        {p.name}
                      </p>
                      {p.description && (
                        <p className="truncate text-xs text-muted-foreground">
                          {p.description}
                        </p>
                      )}
                    </div>
                    <span className="shrink-0 rounded-md bg-muted/60 px-1.5 py-0.5 text-[10px] text-muted-foreground">
                      {p.visibility}
                    </span>
                  </button>
                ))
              )}
            </div>
            {navbarProjectsHasMore ? (
              <div className="border-t border-border/60 px-4 py-3">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="w-full cursor-pointer rounded-xl"
                  disabled={navbarProjectsLoadingMore}
                  onClick={() => fetchMoreNavbarProjects()}
                >
                  {navbarProjectsLoadingMore ? "Loading…" : "Load more projects"}
                </Button>
              </div>
            ) : null}
          </DialogContent>
        </Dialog>

        <div className="mx-0.5 hidden h-6 w-px bg-border/70 sm:block" />

        <ProfileDropdown />
      </div>
    </header>
  )
}
