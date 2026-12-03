"use client"

import Link from "next/link"

import { adminUserPath } from "@/config/admin-paths"
import { adminLinkAccentClass } from "@/features/admin/ui"
import type { AdminUserRow } from "@/server/admin/users"
import { cn } from "@/shared/lib/utils"

function initialsFromUser(name: string | null, email: string): string {
  const fromName = name?.trim()
  if (fromName) {
    return (
      fromName
        .split(/\s+/)
        .map((n) => n[0])
        .join("")
        .toUpperCase()
        .slice(0, 2) || "?"
    )
  }
  return email.slice(0, 2).toUpperCase() || "?"
}

type AdminUserGridCardProps = {
  user: AdminUserRow
}

/**
 * Super-admin user tile — same outer layout as project grid cards, with a round profile thumbnail.
 */
export function AdminUserGridCard({ user }: AdminUserGridCardProps) {
  const label = user.name?.trim() || user.email
  const src = user.image?.trim()

  return (
    <article
      className={cn(
        "group flex flex-col overflow-hidden rounded-2xl border border-border/60 bg-card/50 shadow-sm ring-1 ring-border/40",
        "transition-[box-shadow,ring-color,transform] hover:-translate-y-0.5 hover:shadow-md hover:ring-primary/20",
      )}
    >
      <Link
        href={adminUserPath(user.id)}
        className={cn(
          "relative block focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/45",
        )}
      >
        <div
          className={cn(
            "flex h-36 w-full items-center justify-center border-b border-border/50",
            "bg-gradient-to-br from-muted/90 via-muted/50 to-muted/25",
          )}
        >
          {src ? (
            // OAuth avatars use arbitrary hosts; next/image would require broad remotePatterns.
            // eslint-disable-next-line @next/next/no-img-element -- external profile URLs, lazy-loaded
            <img
              src={src}
              alt=""
              width={96}
              height={96}
              loading="lazy"
              referrerPolicy="no-referrer"
              className={cn(
                "h-24 w-24 rounded-full object-cover shadow-md ring-2 ring-border/80",
                "transition-transform duration-200 group-hover:scale-[1.03]",
              )}
            />
          ) : (
            <span
              className={cn(
                "flex h-24 w-24 items-center justify-center rounded-full bg-primary/15 shadow-md ring-2 ring-border/80",
                "font-heading text-2xl font-bold text-primary tabular-nums",
                "transition-transform duration-200 group-hover:scale-[1.03]",
              )}
              aria-hidden
            >
              {initialsFromUser(user.name, user.email)}
            </span>
          )}
          <span className="sr-only">Open user {label}</span>
        </div>
      </Link>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <div className="min-w-0">
          <Link
            href={adminUserPath(user.id)}
            className={cn(
              adminLinkAccentClass,
              "line-clamp-2 text-base font-semibold leading-snug break-words",
            )}
          >
            {user.email}
          </Link>
          <p
            className="mt-1 truncate text-xs text-muted-foreground"
            title={user.name ?? undefined}
          >
            {user.name ?? "—"}
          </p>
        </div>
        <div className="mt-auto flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
          <span className="rounded-md bg-muted/70 px-2 py-0.5 font-semibold text-foreground">
            {user.hasCompletedOnboarding ? "Onboarding done" : "Onboarding pending"}
          </span>
          {user.emailVerifiedAt ? (
            <span className="rounded-md bg-emerald-500/10 px-2 py-0.5 font-medium text-emerald-800 dark:text-emerald-300">
              Verified
            </span>
          ) : (
            <span className="rounded-md bg-amber-500/10 px-2 py-0.5 font-medium text-amber-900 dark:text-amber-200">
              Unverified
            </span>
          )}
        </div>
        <time
          className="text-[11px] tabular-nums text-muted-foreground"
          dateTime={user.createdAt.toISOString()}
        >
          {user.createdAt.toLocaleString()}
        </time>
      </div>
    </article>
  )
}
