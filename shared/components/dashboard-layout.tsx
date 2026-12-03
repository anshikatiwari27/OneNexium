"use client"

import dynamic from "next/dynamic"
import { useSession } from "next-auth/react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { motion } from "motion/react"
import {
  LayoutDashboard,
  FolderOpen,
  LayoutGrid,
  Settings,
  LogOut,
  Plus,
  Coins,
} from "lucide-react"
import { useCallback, useEffect, useState } from "react"
import { SignInButton } from "@/shared/components/ui/signin"
import { Skeleton } from "@/shared/components/ui/skeleton"

import { routes } from "@/config/routes"
import DashboardNavbar from "@/shared/components/dashboard-navbar"
import { UserAvatar } from "@/shared/components/user-avatar"
import { APP_NAME } from "@/shared/lib/brand"

const AiAssistant = dynamic(() => import("@/shared/components/ai-assistant"), {
  ssr: false,
  loading: () => null,
})

const NAV_ITEMS = [
  { label: "Dashboard", href: routes.platform.dashboard, icon: LayoutDashboard },
  { label: "Projects", href: routes.platform.projects, icon: FolderOpen },
  { label: "Templates", href: routes.platform.templates, icon: LayoutGrid },
  { label: "Billing", href: routes.platform.billing, icon: Coins },
  { label: "Settings", href: routes.platform.settings, icon: Settings },
]

function SidebarAmbientPattern() {
  return (
    <div
      className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle,rgba(15,23,42,0.055)_1px,transparent_1px)] bg-[length:24px_24px] dark:bg-[radial-gradient(circle,rgba(255,255,255,0.05)_1px,transparent_1px)] dark:bg-[length:24px_24px]"
      aria-hidden
    />
  )
}

function SidebarSkeleton() {
  return (
    <div className="flex h-screen flex-col overflow-hidden bg-background">
      <div className="flex h-14 shrink-0 items-center border-b border-border px-4">
        <Skeleton className="h-8 w-32" />
      </div>
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <div className="w-64 space-y-4 border-r border-border p-4">
          <div className="mt-4 space-y-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-10 w-full rounded-xl" />
            ))}
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-hidden p-8">
          <Skeleton className="mb-6 h-10 w-64" />
          <Skeleton className="h-48 w-full rounded-3xl" />
        </div>
      </div>
    </div>
  )
}

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const { data: session, status } = useSession()
  const pathname = usePathname()
  const router = useRouter()
  const [collapsed, setCollapsed] = useState(false)
  const toggleSidebar = useCallback(() => setCollapsed((c) => !c), [])

  useEffect(() => {
    if (status === "unauthenticated") {
      router.replace(`${routes.auth.login}?callbackUrl=${encodeURIComponent(pathname)}`)
    }
  }, [status, router, pathname])

  if (status === "loading" || !session?.user) {
    return <SidebarSkeleton />
  }

  const name = session.user.name ?? "User"
  const email = session.user.email ?? ""
  const image = session.user.image

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-background">
      <DashboardNavbar collapsed={collapsed} onToggleSidebar={toggleSidebar} />

      <div className="flex min-h-0 flex-1 items-stretch overflow-hidden">
        <motion.aside
          initial={false}
          animate={{ width: collapsed ? 72 : 256 }}
          transition={{ duration: 0.25, ease: "easeInOut" }}
          className="relative flex h-full min-h-0 shrink-0 flex-col overflow-hidden border-r border-border bg-card"
        >
          <SidebarAmbientPattern />

          <div className="relative z-10 px-3 pb-2 pt-4">
            <Link
              href={routes.platform.create}
              className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-foreground px-3 py-2.5 text-sm font-semibold text-background shadow-md transition-all hover:opacity-90"
            >
              <Plus className="h-4 w-4 shrink-0" />
              {!collapsed ? <span>New Project</span> : null}
            </Link>
          </div>

          <nav
            className="relative z-10 flex-1 space-y-1 overflow-y-auto px-3 py-2"
            aria-label="Workspace navigation"
          >
            {NAV_ITEMS.map((item) => {
              const isActive =
                pathname === item.href || pathname.startsWith(`${item.href}/`)
              const Icon = item.icon

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all ${
                    isActive
                      ? "bg-foreground/[0.06] text-foreground shadow-sm"
                      : "text-muted-foreground hover:bg-accent hover:text-foreground"
                  }`}
                >
                  <Icon className="h-[18px] w-[18px] shrink-0" />
                  {!collapsed ? (
                    <span className="truncate">{item.label}</span>
                  ) : null}
                </Link>
              )
            })}
          </nav>

          <div className="relative z-10 shrink-0 space-y-2 border-t border-border p-3">
            <div className="flex items-center gap-3 rounded-xl px-2 py-2">
              <UserAvatar name={name} image={image} size={32} />
              {!collapsed ? (
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-foreground">
                    {name}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {email || APP_NAME}
                  </p>
                </div>
              ) : null}
            </div>

            <SignInButton
              signOutText={collapsed ? "" : "Sign Out"}
              variant="ghost"
              size="sm"
              className="w-full cursor-pointer justify-start gap-3 text-muted-foreground hover:text-foreground"
            >
              {collapsed ? <LogOut className="h-4 w-4" /> : null}
            </SignInButton>
          </div>
        </motion.aside>

        <main className="min-h-0 flex-1 overflow-y-auto">{children}</main>
      </div>

      <AiAssistant />
    </div>
  )
}
