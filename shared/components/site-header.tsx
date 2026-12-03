"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { motion } from "motion/react"
import { useSession } from "next-auth/react"
import { LayoutDashboard, Menu } from "lucide-react"
import { routes } from "@/config/routes"
import { LOGO_URL, APP_NAME } from "@/shared/lib/brand"
import { Skeleton } from "@/shared/components/ui/skeleton"
import { AppThemeSegment } from "@/shared/components/theme"
import {
  Sheet,
  SheetTrigger,
  SheetContent,
  SheetTitle,
} from "@/shared/components/ui/sheet"

const NAV_LINKS = [
  { label: "Products", href: "/products" },
  { label: "Solutions", href: "/solutions" },
  { label: "Blog", href: routes.marketing.blog },
  { label: "Pricing", href: "/pricing" },
] as const

export default function SiteHeader() {
  const pathname = usePathname()
  const router = useRouter()
  const { status } = useSession()
  const [open, setOpen] = useState(false)

  useEffect(() => {
    setOpen(false)
  }, [pathname])

  return (
    <header className="fixed top-0 z-50 w-full border-b border-border/50 bg-background/85 backdrop-blur-md md:bg-background/70 md:backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between px-6">
        <Link href="/" className="flex min-w-0 items-center gap-2.5">
          <motion.div
            initial={false}
            animate={{
              opacity: 1,
              scale: 1,
              filter: [
                "drop-shadow(0 0 0px rgba(0,0,0,0))",
                "drop-shadow(0 0 8px rgba(0,0,0,0.3))",
                "drop-shadow(0 0 0px rgba(0,0,0,0))",
              ],
            }}
            transition={{
              opacity: { duration: 0.5 },
              scale: { duration: 0.5 },
              filter: { duration: 2.5, repeat: Infinity, ease: "easeInOut" },
            }}
            whileHover={{ scale: 1.04 }}
            className="relative shrink-0"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={LOGO_URL}
              alt={APP_NAME}
              width={160}
              height={40}
              className="h-8 w-auto max-w-[min(140px,42vw)] object-contain object-left"
            />
          </motion.div>
        </Link>

        <nav className="hidden items-center gap-8 text-sm font-medium text-muted-foreground md:flex">
          {NAV_LINKS.map((link) => {
            const active =
              pathname === link.href ||
              (link.href === routes.marketing.blog &&
                pathname.startsWith(`${routes.marketing.blog}/`))
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`transition-colors hover:text-foreground ${
                  active ? "text-foreground" : ""
                }`}
              >
                {link.label}
              </Link>
            )
          })}
        </nav>

        <div className="flex items-center gap-3 sm:gap-4">
          <AppThemeSegment compact />

          {status === "loading" ? (
            <Skeleton className="h-9 w-24 rounded-full" />
          ) : null}

          {status === "unauthenticated" ? (
            <>
              <Link
                href="/login"
                className="hidden text-sm font-medium transition-colors hover:text-foreground sm:block"
              >
                Sign in
              </Link>
              <Link
                href="/signup"
                className="hidden rounded-full bg-foreground px-4 py-2 text-sm font-medium text-background shadow-md transition-all hover:opacity-90 md:inline-flex"
              >
                Get Started
              </Link>
            </>
          ) : null}

          {status === "authenticated" ? (
            <button
              type="button"
              onClick={() => router.push(routes.platform.dashboard)}
              className="hidden cursor-pointer items-center gap-2 rounded-full bg-foreground px-4 py-2 text-sm font-medium text-background shadow-md transition-all hover:opacity-90 md:flex"
            >
              <LayoutDashboard className="h-4 w-4" />
              Dashboard
            </button>
          ) : null}

          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border text-foreground transition-colors hover:bg-accent md:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </SheetTrigger>
            <SheetContent>
              <SheetTitle className="sr-only">Navigation</SheetTitle>
              <nav className="flex flex-col gap-1 px-4 pt-14">
                {NAV_LINKS.map((link) => {
                  const active =
                    pathname === link.href ||
                    (link.href === routes.marketing.blog &&
                      pathname.startsWith(`${routes.marketing.blog}/`))
                  return (
                    <Link
                      key={link.href}
                      href={link.href}
                      className={`rounded-lg px-3 py-2.5 text-base font-medium transition-colors hover:bg-accent ${
                        active
                          ? "bg-accent text-foreground"
                          : "text-muted-foreground"
                      }`}
                    >
                      {link.label}
                    </Link>
                  )
                })}
              </nav>

              <div className="mt-auto flex flex-col gap-3 border-t border-border p-4">
                <AppThemeSegment />
                {status === "unauthenticated" ? (
                  <>
                    <Link
                      href="/login"
                      className="rounded-lg border border-border px-4 py-2.5 text-center text-sm font-medium text-foreground transition-colors hover:bg-accent"
                    >
                      Sign in
                    </Link>
                    <Link
                      href="/signup"
                      className="rounded-lg bg-foreground px-4 py-2.5 text-center text-sm font-medium text-background shadow-sm transition-all hover:opacity-90"
                    >
                      Get Started
                    </Link>
                  </>
                ) : null}
                {status === "authenticated" ? (
                  <button
                    type="button"
                    onClick={() => router.push(routes.platform.dashboard)}
                    className="flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-foreground px-4 py-2.5 text-sm font-medium text-background shadow-sm transition-all hover:opacity-90"
                  >
                    <LayoutDashboard className="h-4 w-4" />
                    Dashboard
                  </button>
                ) : null}
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  )
}
