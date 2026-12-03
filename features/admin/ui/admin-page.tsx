import type { ReactNode } from "react"

import { cn } from "@/shared/lib/utils"

const pageMax: Record<"default" | "wide" | "full", string> = {
  default: "max-w-5xl",
  wide: "max-w-[min(100%,var(--admin-content-max))]",
  full: "max-w-7xl",
}

type AdminPageProps = {
  children: ReactNode
  size?: keyof typeof pageMax
  className?: string
}

/**
 * Single content column for every /admin route: consistent horizontal cap and vertical rhythm.
 */
export function AdminPage({ children, size = "wide", className }: AdminPageProps) {
  return (
    <div
      className={cn(
        "mx-auto flex w-full flex-col gap-[var(--admin-rhythm-section)] sm:gap-10",
        pageMax[size],
        className,
      )}
    >
      {children}
    </div>
  )
}

type AdminPageHeaderProps = {
  /** Small label above the title (e.g. “Directory”, “Detail”) */
  eyebrow?: string
  title: string
  description?: string
  action?: ReactNode
  className?: string
}

export function AdminPageHeader({
  eyebrow,
  title,
  description,
  action,
  className,
}: AdminPageHeaderProps) {
  return (
    <header
      className={cn(
        "flex flex-col gap-4 border-b border-border/50 pb-6 sm:flex-row sm:items-end sm:justify-between",
        className,
      )}
    >
      <div className="min-w-0 space-y-2">
        {eyebrow ? (
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-muted-foreground">
            {eyebrow}
          </p>
        ) : null}
        <h1 className="admin-prose-balance font-heading text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
          {title}
        </h1>
        {description ? (
          <p className="max-w-2xl text-sm leading-[var(--admin-prose-tight)] text-muted-foreground sm:text-base">
            {description}
          </p>
        ) : null}
      </div>
      {action ? <div className="flex shrink-0 flex-wrap gap-2">{action}</div> : null}
    </header>
  )
}
