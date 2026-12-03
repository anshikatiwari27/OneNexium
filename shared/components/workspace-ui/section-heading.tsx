import type { ReactNode } from "react"

import { cn } from "@/shared/lib/utils"

export interface SectionHeadingProps {
  /** The section label (e.g. "Quick actions", "Recent"). */
  children: ReactNode
  /** Optional right-aligned element such as an "All projects →" link. */
  action?: ReactNode
  id?: string
  className?: string
}

/**
 * Canonical small-caps section label used between the page header
 * and a content block (list/grid/card stack). Replaces ad-hoc
 * `text-xs font-bold uppercase tracking-[0.22em]` styles scattered
 * across the workspace pages.
 */
export function SectionHeading({
  children,
  action,
  id,
  className,
}: SectionHeadingProps) {
  return (
    <div
      className={cn(
        "mb-4 flex flex-wrap items-end justify-between gap-3",
        className,
      )}
    >
      <h2
        id={id}
        className="text-xs font-bold uppercase tracking-[0.22em] text-muted-foreground"
      >
        {children}
      </h2>
      {action ? <div className="flex items-center gap-2">{action}</div> : null}
    </div>
  )
}

export default SectionHeading
