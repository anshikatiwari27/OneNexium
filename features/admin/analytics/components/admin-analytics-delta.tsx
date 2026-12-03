import { cn } from "@/shared/lib/utils"
import type { AdminPeriodComparison } from "@/server/admin/analytics"

export type AdminAnalyticsDeltaTone = "growth" | "risk"

type AdminAnalyticsDeltaProps = {
  comp: AdminPeriodComparison
  /** growth: higher is better (green when up). risk: higher is worse (red when up). */
  tone: AdminAnalyticsDeltaTone
  /** "period" copy — full prior window of same length */
  className?: string
}

/**
 * Period-over-period hint for enterprise analytics tiles (vs previous window).
 */
export function AdminAnalyticsDelta({ comp, tone, className }: AdminAnalyticsDeltaProps) {
  const { current, previous, pctChange } = comp

  if (previous === 0 && current > 0) {
    return (
      <span className={cn("text-xs font-medium text-primary", className)}>
        New activity vs prior window
      </span>
    )
  }
  if (previous === 0 && current === 0) {
    return (
      <span className={cn("text-xs text-muted-foreground", className)}>No prior baseline</span>
    )
  }
  if (pctChange === null) {
    return null
  }

  const rounded = Math.round(pctChange * 10) / 10
  const up = pctChange > 0
  const flat = rounded === 0

  let cls: string
  if (flat) {
    cls = "text-muted-foreground"
  } else if (tone === "growth") {
    cls = up
      ? "text-emerald-600 dark:text-emerald-400"
      : "text-amber-700 dark:text-amber-400"
  } else {
    cls = up ? "text-destructive" : "text-emerald-600 dark:text-emerald-400"
  }

  const arrow = flat ? "→" : up ? "↑" : "↓"

  return (
    <span className={cn("text-xs font-semibold tabular-nums", cls, className)}>
      {arrow} {flat ? "0" : Math.abs(rounded)}% vs prior period
    </span>
  )
}
