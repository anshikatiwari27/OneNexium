import type { ReactNode } from "react"
import Link from "next/link"

import { cn } from "@/shared/lib/utils"

import { adminMetricGridClass } from "./tokens"

type AdminMetricCardProps = {
  label: string
  value: number
  sub?: string
  /** e.g. `<Users className="h-4 w-4" />` — tint applied by the card */
  icon?: ReactNode
  /** When set, the whole tile links to a directory screen (hover/focus affordances). */
  href?: string
  className?: string
}

/**
 * KPI tile — shadcn-style card: thin border, soft shadow, optional header icon.
 */
export function AdminMetricCard({
  label,
  value,
  sub,
  icon,
  href,
  className,
}: AdminMetricCardProps) {
  const shell = cn(
    "flex flex-col rounded-xl border border-border bg-card p-5 text-card-foreground shadow-sm",
    "transition-[box-shadow,border-color] duration-200",
    href
      ? "hover:border-primary/25 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
      : "hover:shadow-md",
    className,
  )

  const body = (
    <>
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          {label}
        </p>
        {icon != null ? (
          <div
            className="flex shrink-0 rounded-md border border-border/60 bg-muted/40 p-1.5 text-muted-foreground [&_svg]:block"
            aria-hidden
          >
            {icon}
          </div>
        ) : null}
      </div>
      <p className="mt-3 font-heading text-3xl font-bold tabular-nums tracking-tight sm:text-3xl sm:leading-none">
        {value.toLocaleString()}
      </p>
      {sub != null && sub.length > 0 ? (
        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{sub}</p>
      ) : null}
    </>
  )

  if (href) {
    return (
      <Link href={href} className={shell}>
        {body}
      </Link>
    )
  }

  return <div className={shell}>{body}</div>
}

export { adminMetricGridClass }
